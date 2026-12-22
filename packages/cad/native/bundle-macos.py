#!/usr/bin/env python3
"""Copies the helper's non-system dylibs (Homebrew's OCCT, TBB, freetype ...) next to it, in libs/, and points every load
command at them (@rpath; one rpath per file), then signs ad hoc. Usage: bundle-macos.py <dir with nodebase-cad-helper>"""
import os, re, shutil, subprocess, sys

out = sys.argv[1]; exe = os.path.join(out, "nodebase-cad-helper"); libs = os.path.join(out, "libs"); os.makedirs(libs, exist_ok=True)
run = lambda *a: subprocess.run(a, check=True, capture_output=True, text=True).stdout
def deps(f):
    return [l.strip().split(" (")[0] for l in run("otool", "-L", f).splitlines()[1:] if l.strip()]
def rpaths(f):
    t = run("otool", "-l", f); return re.findall(r"cmd LC_RPATH\n\s+cmdsize \d+\n\s+path (.+?) \(offset", t)
def local(p):
    return not (p.startswith("/usr/lib/") or p.startswith("/System/"))
def resolve(p, origin):
    if p.startswith("@rpath/"):
        for r in rpaths(origin):
            q = os.path.join(r.replace("@loader_path", os.path.dirname(origin)).replace("@executable_path", os.path.dirname(exe)), p[7:])
            if os.path.exists(q): return q
        for base in ("/opt/homebrew/lib", "/usr/local/lib"):
            q = os.path.join(base, p[7:])
            if os.path.exists(q): return q
        return None
    if p.startswith("@loader_path/"): return os.path.join(os.path.dirname(origin), p[13:])
    return p

origin_of = {}; todo = [exe]; done = set()
while todo:
    f = todo.pop(); done.add(f)
    for d in deps(f):
        if d.startswith("@rpath/") and os.path.basename(d) == os.path.basename(f): continue
        if not local(d) and not d.startswith("@"): continue
        src = resolve(d, origin_of.get(f, f)); name = os.path.basename(d)
        if not src or not os.path.exists(src): continue
        dst = os.path.join(libs, name)
        if not os.path.exists(dst):
            shutil.copy2(os.path.realpath(src), dst); os.chmod(dst, 0o755); origin_of[dst] = os.path.realpath(src); todo.append(dst)

for f in [exe] + [os.path.join(libs, n) for n in os.listdir(libs)]:
    for d in deps(f):
        name = os.path.basename(d)
        if os.path.exists(os.path.join(libs, name)) and (local(d) or d.startswith("@")) and d != f"@rpath/{name}":
            subprocess.run(["install_name_tool", "-change", d, f"@rpath/{name}", f], check=True, capture_output=True)
    if f != exe: subprocess.run(["install_name_tool", "-id", f"@rpath/{os.path.basename(f)}", f], check=True, capture_output=True)
    for r in set(rpaths(f)):
        while r in rpaths(f): subprocess.run(["install_name_tool", "-delete_rpath", r, f], check=True, capture_output=True)
    subprocess.run(["install_name_tool", "-add_rpath", "@executable_path/libs" if f == exe else "@loader_path", f], check=True, capture_output=True)
    subprocess.run(["codesign", "--force", "-s", "-", f], check=True, capture_output=True)
print(len(os.listdir(libs)), "libraries bundled")
