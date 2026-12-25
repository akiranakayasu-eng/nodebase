// nodebase-cad-helper: evaluates a CAD recipe (format nodebase.cad/1) with Open CASCADE Technology and answers with triangle meshes
// (and STEP files on request). One JSON request per line on stdin, one JSON answer per line on stdout. Generic geometry only:
// splines through points, lofts, primitives, half-spaces, booleans, fillets near a point, shape repair, triangulation, STEP.
// The recipe format is documented in ../README.md and typed in ../src/recipe.ts.
#include "json.hpp"

#include <BRepAdaptor_Curve.hxx>
#include <BRepAlgoAPI_Common.hxx>
#include <BRepAlgoAPI_Cut.hxx>
#include <BRepAlgoAPI_Fuse.hxx>
#include <BRepBuilderAPI_MakeEdge.hxx>
#include <BRepBuilderAPI_MakeWire.hxx>
#include <BRepCheck_Analyzer.hxx>
#include <BRepFilletAPI_MakeFillet.hxx>
#include <BRepGProp.hxx>
#include <BRepMesh_IncrementalMesh.hxx>
#include <BRepOffsetAPI_ThruSections.hxx>
#include <BRepPrimAPI_MakeBox.hxx>
#include <BRepPrimAPI_MakeCylinder.hxx>
#include <BRepPrimAPI_MakeSphere.hxx>
#include <BRepTools.hxx>
#include <BRep_Builder.hxx>
#include <BRep_Tool.hxx>
#include <GProp_GProps.hxx>
#include <GeomAPI_Interpolate.hxx>
#include <GeomAPI_ProjectPointOnSurf.hxx>
#include <GeomLProp_SLProps.hxx>
#include <Geom_BSplineCurve.hxx>
#include <Poly_Triangulation.hxx>
#include <STEPControl_Writer.hxx>
#include <Interface_Static.hxx>
#include <ShapeFix_Shape.hxx>
#include <ShapeUpgrade_UnifySameDomain.hxx>
#include <Standard_Version.hxx>
#include <TColgp_HArray1OfPnt.hxx>
#include <TopExp.hxx>
#include <TopExp_Explorer.hxx>
#include <TopTools_IndexedDataMapOfShapeListOfShape.hxx>
#include <TopTools_IndexedMapOfShape.hxx>
#include <TopTools_ListOfShape.hxx>
#include <TopoDS.hxx>
#include <TopoDS_Edge.hxx>
#include <TopoDS_Face.hxx>
#include <TopoDS_Shape.hxx>
#include <gp_Ax2.hxx>

#include <poll.h>
#include <signal.h>
#include <sys/wait.h>
#include <unistd.h>

#include <chrono>
#include <cmath>
#include <cstdio>
#include <cstring>
#include <fstream>
#include <iostream>
#include <sstream>
#include <string>
#include <vector>
#include <set>
#include <map>

using nbjson::Value;
static const char* HELPER_VERSION = "0.1.0";

// ---------- small helpers ----------
static gp_Pnt P(const Value& v) { return gp_Pnt(v.at(0).num(), v.at(1).num(), v.at(2).num()); }
static gp_Vec Vv(const Value& v) { return gp_Vec(v.at(0).num(), v.at(1).num(), v.at(2).num()); }

static double volumeOf(const TopoDS_Shape& s) { GProp_GProps g; BRepGProp::VolumeProperties(s, g); return g.Mass(); }
static bool validOf(const TopoDS_Shape& s) { BRepCheck_Analyzer a(s); return a.IsValid() == Standard_True; }
static int solidCount(const TopoDS_Shape& s) { int n = 0; for (TopExp_Explorer e(s, TopAbs_SOLID); e.More(); e.Next()) n++; return n; }

static std::string b64(const void* data, size_t len) {
  static const char* T = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  const unsigned char* p = (const unsigned char*)data; std::string r; r.reserve((len + 2) / 3 * 4);
  for (size_t i = 0; i < len; i += 3) {
    unsigned v = p[i] << 16 | (i + 1 < len ? p[i + 1] << 8 : 0) | (i + 2 < len ? p[i + 2] : 0);
    r += T[v >> 18 & 63]; r += T[v >> 12 & 63]; r += i + 1 < len ? T[v >> 6 & 63] : '='; r += i + 2 < len ? T[v & 63] : '=';
  }
  return r;
}

static std::string brepToString(const TopoDS_Shape& s) { std::ostringstream o; o.precision(17); BRepTools::Write(s, o); return o.str(); }   // full precision: the stream default (6 digits) breaks shapes
static TopoDS_Shape brepFromString(const std::string& t) { std::istringstream i(t); TopoDS_Shape s; BRep_Builder b; BRepTools::Read(s, i, b); return s; }

// ---------- edges: which two faces meet there, and how sharply ----------
struct EdgeInfo { TopoDS_Edge e; gp_Pnt p[3]; bool sharp; };

static gp_Dir faceNormalAt(const TopoDS_Face& f, const gp_Pnt& p) {
  Handle(Geom_Surface) s = BRep_Tool::Surface(f); GeomAPI_ProjectPointOnSurf pr(p, s); if (pr.NbPoints() == 0) return gp_Dir(0, 0, 1);
  double u, v; pr.LowerDistanceParameters(u, v); GeomLProp_SLProps pp(s, u, v, 1, 1e-6); return pp.IsNormalDefined() ? pp.Normal() : gp_Dir(0, 0, 1);
}

static std::vector<EdgeInfo> twoFaceEdges(const TopoDS_Shape& s, double minDeg) {
  TopTools_IndexedDataMapOfShapeListOfShape m; TopExp::MapShapesAndUniqueAncestors(s, TopAbs_EDGE, TopAbs_FACE, m);
  std::vector<EdgeInfo> out;
  for (int i = 1; i <= m.Extent(); i++) {
    const TopTools_ListOfShape& fs = m.FindFromIndex(i); if (fs.Extent() != 2) continue;
    TopoDS_Edge e = TopoDS::Edge(m.FindKey(i)); if (BRep_Tool::Degenerated(e)) continue;
    BRepAdaptor_Curve c(e); double a = c.FirstParameter(), b = c.LastParameter();
    EdgeInfo ei; ei.e = e; const double ts[3] = {0.1, 0.5, 0.9}; for (int k = 0; k < 3; k++) ei.p[k] = c.Value(a + ts[k] * (b - a));
    gp_Dir n1 = faceNormalAt(TopoDS::Face(fs.First()), ei.p[1]), n2 = faceNormalAt(TopoDS::Face(fs.Last()), ei.p[1]);
    double d = std::fabs(n1.Dot(n2)); ei.sharp = std::acos(std::min(1.0, d)) * 180.0 / M_PI > minDeg; out.push_back(ei);
  }
  return out;
}

// ---------- run a shape operation in a child process with a time limit (OCCT can hang); empty result = failed or timed out ----------
template <class F> static bool inChild(F f, double limitSec, TopoDS_Shape& out) {
  int fd[2]; if (pipe(fd) != 0) return false;
  pid_t pid = fork();
  if (pid < 0) { close(fd[0]); close(fd[1]); return false; }
  if (pid == 0) {
    close(fd[0]); std::string res;
    try { TopoDS_Shape t; if (f(t)) res = brepToString(t); } catch (...) {}
    size_t off = 0; while (off < res.size()) { ssize_t w = write(fd[1], res.data() + off, res.size() - off); if (w <= 0) break; off += w; }
    close(fd[1]); _exit(0);
  }
  close(fd[1]); std::string buf; char tmp[65536];
  auto deadline = std::chrono::steady_clock::now() + std::chrono::milliseconds((long)(limitSec * 1000)); bool timedOut = false;
  for (;;) {
    long ms = std::chrono::duration_cast<std::chrono::milliseconds>(deadline - std::chrono::steady_clock::now()).count();
    if (ms <= 0) { timedOut = true; break; }
    pollfd p{fd[0], POLLIN, 0}; int k = poll(&p, 1, (int)std::min(ms, 1000L)); if (k < 0) break; if (k == 0) continue;
    ssize_t n = read(fd[0], tmp, sizeof tmp); if (n <= 0) break; buf.append(tmp, n);
  }
  close(fd[0]);
  if (timedOut) kill(pid, SIGKILL);
  int st; waitpid(pid, &st, 0);
  if (timedOut || buf.empty()) return false;
  out = brepFromString(buf); return !out.IsNull() && validOf(out);   // checked again after the copy back
}

// ---------- fillet in a child process (OCCT can hang): result only when valid, one solid, and the volume nearly unchanged ----------
static bool filletChild(const TopoDS_Shape& s, double r, const std::vector<TopoDS_Edge>& es, double volTol, double limitSec, TopoDS_Shape& out) {
  return inChild([&](TopoDS_Shape& t) {
    BRepFilletAPI_MakeFillet mk(s); for (auto& e : es) mk.Add(r, e); mk.Build(); if (!mk.IsDone()) return false;
    t = mk.Shape(); double v0 = volumeOf(s), v1 = volumeOf(t);
    return validOf(t) && solidCount(t) == 1 && std::fabs(v1 - v0) < volTol * std::fabs(v0);
  }, limitSec, out);
}

static double dist(const gp_Pnt& a, const gp_Pnt& b) { return a.Distance(b); }

// Rounds the sharp edges near `center`: all at once with the first radius that works, else edge by edge (each re-found by its midpoint).
static TopoDS_Shape filletNear(const TopoDS_Shape& s0, const Value& op, std::vector<std::string>& log) {
  gp_Pnt c = P(op["center"]); double reach = op.numOr("reach", 25), skipIn = op.numOr("skipInside", 0), minDeg = op.numOr("minAngleDeg", 8);
  double volTol = op.numOr("volumeTol", 0.03), limit = op.numOr("timeoutSec", 20); int maxSingle = (int)op.numOr("maxSingle", 99);
  std::vector<double> radii; if (op.has("radii")) for (auto& r : op["radii"].a) radii.push_back(r.num()); else radii = {0.8, 0.5, 0.3, 0.15};
  auto pick = [&](const TopoDS_Shape& s) { std::vector<EdgeInfo> r; for (auto& ei : twoFaceEdges(s, minDeg)) {
      double mn = 1e18, mx = 0; for (auto& p : ei.p) { double d = dist(p, c); mn = std::min(mn, d); mx = std::max(mx, d); }
      if (mn < reach && mx > skipIn && ei.sharp) r.push_back(ei); } return r; };
  std::vector<EdgeInfo> es = pick(s0); if (es.empty()) return s0;
  std::vector<TopoDS_Edge> all; for (auto& ei : es) all.push_back(ei.e);
  TopoDS_Shape out;
  for (double r : radii) if (filletChild(s0, r, all, volTol, limit, out)) { char b[64]; snprintf(b, sizeof b, "%zu@%g", es.size(), r); log.push_back(b); return out; }
  TopoDS_Shape s = s0; int ok = 0, tried = 0;
  for (auto& ei : es) {
    if (tried++ >= maxSingle) break;
    double best = 1e18; TopoDS_Edge cand; for (auto& e2 : twoFaceEdges(s, 0)) { double d = dist(e2.p[1], ei.p[1]); if (d < best) { best = d; cand = e2.e; } }
    if (cand.IsNull()) continue;
    for (double r : radii) if (filletChild(s, r, {cand}, volTol, limit, out)) { s = out; ok++; break; }
  }
  char b[64]; snprintf(b, sizeof b, "%d/%zu", ok, es.size()); log.push_back(b); return s;
}

// ---------- recipe evaluation ----------
struct Ctx { bool trace = false; const Value* nodes; std::map<std::string, TopoDS_Shape> memo; std::map<std::string, std::vector<std::string>> log; };

static TopoDS_Wire splineWire(const Value& pts, bool closed) {
  int n = (int)pts.a.size(); if (n < 3) throw std::runtime_error("a section needs at least 3 points");
  Handle(TColgp_HArray1OfPnt) arr = new TColgp_HArray1OfPnt(1, n); for (int i = 0; i < n; i++) arr->SetValue(i + 1, P(pts.at(i)));
  GeomAPI_Interpolate in(arr, closed ? Standard_True : Standard_False, 1e-6); in.Perform(); if (!in.IsDone()) throw std::runtime_error("spline through the points failed");
  return BRepBuilderAPI_MakeWire(BRepBuilderAPI_MakeEdge(in.Curve()).Edge()).Wire();
}

static TopoDS_Shape eval(Ctx& cx, const std::string& id);

static TopoDS_Shape evalOp(Ctx& cx, const std::string& id, const Value& op) {
  const std::string& k = op["op"].str(); auto& lg = cx.log[id];
  if (k == "ref") return eval(cx, op["of"].str());
  if (k == "loft") {
    BRepOffsetAPI_ThruSections ts(Standard_True, op.boolOr("ruled", false) ? Standard_True : Standard_False, 1e-6);
    for (auto& sec : op["sections"].a) ts.AddWire(splineWire(sec, true));
    ts.Build(); if (!ts.IsDone()) throw std::runtime_error("loft failed: " + id); return ts.Shape();
  }
  if (k == "sphere") return BRepPrimAPI_MakeSphere(P(op["center"]), op["r"].num()).Shape();
  if (k == "cylinder") return BRepPrimAPI_MakeCylinder(gp_Ax2(P(op["base"]), gp_Dir(Vv(op["dir"]))), op["r"].num(), op["h"].num()).Shape();
  if (k == "halfspace") {   // the side where (X - point) . normal <= 0, as a large box
    double B = op.numOr("size", 200); gp_Dir n(Vv(op["normal"])); gp_Pnt p = P(op["point"]);
    gp_Dir x = std::fabs(n.Z()) < 0.9 ? gp_Dir(gp_Vec(0, 0, 1).Crossed(gp_Vec(n))) : gp_Dir(gp_Vec(1, 0, 0).Crossed(gp_Vec(n)));
    gp_Dir y = n.Crossed(x); gp_Pnt o = p.Translated(-B * gp_Vec(n) - B * gp_Vec(x) - B * gp_Vec(y));
    return BRepPrimAPI_MakeBox(gp_Ax2(o, n, x), 2 * B, 2 * B, B).Shape();
  }
  if (k == "union" || k == "cut" || k == "intersect") {
    TopoDS_Shape a = eval(cx, op["a"].str());
    std::vector<std::string> bs; if (op["b"].kind == Value::Arr) for (auto& v : op["b"].a) bs.push_back(v.str()); else bs.push_back(op["b"].str());
    for (auto& bid : bs) {
      TopoDS_Shape b = eval(cx, bid);
      TopoDS_Shape r;
      if (k == "union") { BRepAlgoAPI_Fuse op_(a, b); if (op_.HasErrors()) throw std::runtime_error("union failed in " + id); r = op_.Shape(); }
      else if (k == "cut") { BRepAlgoAPI_Cut op_(a, b); if (op_.HasErrors()) throw std::runtime_error("cut failed in " + id); r = op_.Shape(); }
      else { BRepAlgoAPI_Common op_(a, b); if (op_.HasErrors()) throw std::runtime_error("intersect failed in " + id); r = op_.Shape(); }
      a = r;
    }
    if (op.boolOr("clean", k == "union")) {   // merge faces split by the boolean; can hang on some shapes, so in a child with a limit
      TopoDS_Shape c, in = a;
      if (inChild([&](TopoDS_Shape& t) { ShapeUpgrade_UnifySameDomain u(in, Standard_True, Standard_True, Standard_True); u.AllowInternalEdges(Standard_False); u.Build(); t = u.Shape(); return !t.IsNull() && validOf(t); }, op.numOr("cleanTimeoutSec", 10), c)) a = c;
      else lg.push_back("not cleaned");
    }
    if (op.boolOr("repair", true) && !validOf(a)) { Handle(ShapeFix_Shape) f = new ShapeFix_Shape(a); f->Perform(); a = f->Shape(); lg.push_back("repaired"); }
    return a;
  }
  if (k == "filletNear") { TopoDS_Shape a = eval(cx, op["of"].str()); return filletNear(a, op, lg); }
  if (k == "repair") { TopoDS_Shape a = eval(cx, op["of"].str()); Handle(ShapeFix_Shape) f = new ShapeFix_Shape(a); f->Perform(); return f->Shape(); }
  throw std::runtime_error("unknown op '" + k + "' in " + id);
}

static TopoDS_Shape eval(Ctx& cx, const std::string& id) {
  auto it = cx.memo.find(id); if (it != cx.memo.end()) return it->second;
  if (!cx.nodes->has(id)) throw std::runtime_error("no node '" + id + "'");
  TopoDS_Shape s;
  try { s = evalOp(cx, id, (*cx.nodes)[id]); }
  catch (const Standard_Failure& e) { throw std::runtime_error("node '" + id + "': OCCT: " + e.GetMessageString()); }
  if (s.IsNull()) throw std::runtime_error("node '" + id + "' gave an empty shape");
  if (cx.trace) { char b[96]; snprintf(b, sizeof b, "trace valid=%d solids=%d volume=%.1f", validOf(s) ? 1 : 0, solidCount(s), volumeOf(s)); cx.log[id].push_back(b); }
  cx.memo[id] = s; return s;
}

// ---------- output ----------
static int meshOf(const TopoDS_Shape& s, double lin, double ang, std::vector<float>& V, std::vector<uint32_t>& I) {
  BRepMesh_IncrementalMesh(s, lin, Standard_False, ang, Standard_True); int missing = 0;
  for (TopExp_Explorer ex(s, TopAbs_FACE); ex.More(); ex.Next()) {
    TopoDS_Face f = TopoDS::Face(ex.Current()); TopLoc_Location loc; Handle(Poly_Triangulation) T = BRep_Tool::Triangulation(f, loc); if (T.IsNull()) { missing++; continue; }
    uint32_t base = (uint32_t)(V.size() / 3); gp_Trsf tr = loc.Transformation();
    for (int i = 1; i <= T->NbNodes(); i++) { gp_Pnt p = T->Node(i).Transformed(tr); V.push_back((float)p.X()); V.push_back((float)p.Y()); V.push_back((float)p.Z()); }
    bool rev = f.Orientation() == TopAbs_REVERSED;
    for (int i = 1; i <= T->NbTriangles(); i++) { int a, b, c; T->Triangle(i).Get(a, b, c); if (rev) std::swap(b, c); I.push_back(base + a - 1); I.push_back(base + b - 1); I.push_back(base + c - 1); }
  }
  return missing;
}

static std::string stepOf(const TopoDS_Shape& s) {
  char path[] = "/tmp/nbcadXXXXXX"; int fd = mkstemp(path); if (fd < 0) throw std::runtime_error("no temp file"); close(fd);
  std::string p = std::string(path) + ".step"; STEPControl_Writer w; Interface_Static::SetCVal("write.step.unit", "MM");
  w.Transfer(s, STEPControl_AsIs); w.Write(p.c_str());
  std::ifstream in(p, std::ios::binary); std::string d((std::istreambuf_iterator<char>(in)), std::istreambuf_iterator<char>()); unlink(p.c_str()); unlink(path); return d;
}

static std::string handle(const Value& req) {
  std::ostringstream o; o.precision(9);
  std::string rid = req.has("id") ? (req["id"].kind == Value::Num ? std::to_string((long long)req["id"].n) : nbjson::quote(req["id"].str())) : "null";
  if (req.has("cmd") && req["cmd"].str() == "version") {
    o << "{\"id\":" << rid << ",\"ok\":true,\"helper\":\"" << HELPER_VERSION << "\",\"occt\":\"" << OCC_VERSION_COMPLETE << "\"}"; return o.str();
  }
  auto t0 = std::chrono::steady_clock::now();
  const Value& r = req["recipe"]; if (!r.has("format") || r["format"].str() != "nodebase.cad/1") throw std::runtime_error("recipe format must be nodebase.cad/1");
  Ctx cx; cx.nodes = &r["nodes"]; cx.trace = req.boolOr("trace", false);   // trace: log validity and volume after every node
  double lin = 0.02, ang = 0.12; if (r.has("mesh")) { lin = r["mesh"].numOr("linear", lin); ang = r["mesh"].numOr("angular", ang); }
  std::vector<std::string> wantStep; if (req.has("step")) for (auto& v : req["step"].a) wantStep.push_back(v.str());
  o << "{\"id\":" << rid << ",\"ok\":true,\"parts\":{";
  bool first = true; std::string steps;
  for (auto& kv : r["outputs"].o) {
    const std::string& name = kv.first; TopoDS_Shape s = eval(cx, kv.second.str());
    bool valid = validOf(s);   // the shape itself, before triangulation is attached
    std::vector<float> V; std::vector<uint32_t> I; int missing = meshOf(s, lin, ang, V, I);
    std::set<std::string> up; std::vector<std::string> st{kv.second.str()};   // this output's own nodes only
    while (!st.empty()) { std::string n = st.back(); st.pop_back(); if (!up.insert(n).second || !cx.nodes->has(n)) continue; const Value& op = (*cx.nodes)[n];
      if (op.has("of")) st.push_back(op["of"].str()); if (op.has("a")) st.push_back(op["a"].str());
      if (op.has("b")) { if (op["b"].kind == Value::Arr) for (auto& v : op["b"].a) st.push_back(v.str()); else st.push_back(op["b"].str()); } }
    std::vector<std::string> lg; for (auto& [nid, l] : cx.log) if (up.count(nid)) for (auto& x : l) lg.push_back(nid + ":" + x);
    o << (first ? "" : ",") << nbjson::quote(name) << ":{\"valid\":" << (valid ? "true" : "false") << ",\"unmeshedFaces\":" << missing << ",\"solids\":" << solidCount(s) << ",\"volume\":" << volumeOf(s)
      << ",\"positions\":\"" << b64(V.data(), V.size() * 4) << "\",\"indices\":\"" << b64(I.data(), I.size() * 4) << "\",\"log\":[";
    for (size_t i = 0; i < lg.size(); i++) o << (i ? "," : "") << nbjson::quote(lg[i]);
    o << "]}"; first = false;
    for (auto& w : wantStep) if (w == name) { std::string d = stepOf(s); steps += (steps.empty() ? "" : ",") + nbjson::quote(name) + ":\"" + b64(d.data(), d.size()) + "\""; }
  }
  double ms = std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now() - t0).count();
  o << "},\"step\":{" << steps << "},\"ms\":" << ms << "}"; return o.str();
}

int main(int argc, char** argv) {
  if (argc > 1 && std::string(argv[1]) == "--version") { std::cout << "nodebase-cad-helper " << HELPER_VERSION << " (OCCT " << OCC_VERSION_COMPLETE << ")\n"; return 0; }
  std::ios::sync_with_stdio(false); std::string line;
  while (std::getline(std::cin, line)) {
    if (line.empty()) continue; std::string out, rid = "null";
    try { Value req = nbjson::Parser(line).parse();
      if (req.has("id")) rid = req["id"].kind == Value::Num ? std::to_string((long long)req["id"].n) : nbjson::quote(req["id"].str());
      out = handle(req); }
    catch (const std::exception& e) { out = "{\"id\":" + rid + ",\"ok\":false,\"error\":" + nbjson::quote(e.what()) + "}"; }
    catch (const Standard_Failure& e) { out = "{\"id\":" + rid + ",\"ok\":false,\"error\":" + nbjson::quote(std::string("OCCT: ") + e.GetMessageString()) + "}"; }
    catch (...) { out = "{\"id\":" + rid + ",\"ok\":false,\"error\":\"unknown error\"}"; }
    std::cout << out << "\n"; std::cout.flush();
  }
  return 0;
}
