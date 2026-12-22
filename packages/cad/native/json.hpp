// Minimal JSON reader/writer for the CAD helper (no dependency). Numbers are doubles; objects keep insertion order.
#pragma once
#include <map>
#include <memory>
#include <stdexcept>
#include <string>
#include <vector>

namespace nbjson {
struct Value {
  enum Kind { Null, Bool, Num, Str, Arr, Obj } kind = Null;
  bool b = false; double n = 0; std::string s; std::vector<Value> a; std::vector<std::pair<std::string, Value>> o;
  bool has(const std::string& k) const { for (auto& p : o) if (p.first == k) return true; return false; }
  const Value& operator[](const std::string& k) const { for (auto& p : o) if (p.first == k) return p.second; throw std::runtime_error("missing key: " + k); }
  const Value& at(size_t i) const { if (i >= a.size()) throw std::runtime_error("index out of range"); return a[i]; }
  double num() const { if (kind != Num) throw std::runtime_error("number expected"); return n; }
  const std::string& str() const { if (kind != Str) throw std::runtime_error("string expected"); return s; }
  double numOr(const std::string& k, double d) const { return has(k) && (*this)[k].kind == Num ? (*this)[k].n : d; }
  bool boolOr(const std::string& k, bool d) const { return has(k) && (*this)[k].kind == Bool ? (*this)[k].b : d; }
};

class Parser {
 public:
  explicit Parser(const std::string& t) : t_(t) {}
  Value parse() { Value v = value(); ws(); if (i_ != t_.size()) fail("trailing text"); return v; }
 private:
  const std::string& t_; size_t i_ = 0;
  [[noreturn]] void fail(const char* m) { throw std::runtime_error(std::string("JSON: ") + m + " at " + std::to_string(i_)); }
  void ws() { while (i_ < t_.size() && (t_[i_] == ' ' || t_[i_] == '\n' || t_[i_] == '\r' || t_[i_] == '\t')) i_++; }
  bool lit(const char* w) { size_t n = std::char_traits<char>::length(w); if (t_.compare(i_, n, w) == 0) { i_ += n; return true; } return false; }
  Value value() {
    ws(); if (i_ >= t_.size()) fail("unexpected end");
    Value v; char c = t_[i_];
    if (c == '{') { i_++; v.kind = Value::Obj; ws(); if (t_[i_] == '}') { i_++; return v; }
      for (;;) { ws(); std::string k = string(); ws(); if (t_[i_++] != ':') fail("':' expected"); v.o.emplace_back(k, value()); ws();
        if (t_[i_] == ',') { i_++; continue; } if (t_[i_] == '}') { i_++; return v; } fail("',' or '}' expected"); } }
    if (c == '[') { i_++; v.kind = Value::Arr; ws(); if (t_[i_] == ']') { i_++; return v; }
      for (;;) { v.a.push_back(value()); ws(); if (t_[i_] == ',') { i_++; continue; } if (t_[i_] == ']') { i_++; return v; } fail("',' or ']' expected"); } }
    if (c == '"') { v.kind = Value::Str; v.s = string(); return v; }
    if (lit("true")) { v.kind = Value::Bool; v.b = true; return v; }
    if (lit("false")) { v.kind = Value::Bool; return v; }
    if (lit("null")) return v;
    size_t st = i_; while (i_ < t_.size() && (isdigit((unsigned char)t_[i_]) || t_[i_] == '-' || t_[i_] == '+' || t_[i_] == '.' || t_[i_] == 'e' || t_[i_] == 'E')) i_++;
    if (st == i_) fail("value expected");
    v.kind = Value::Num; v.n = std::stod(t_.substr(st, i_ - st)); return v;
  }
  std::string string() {
    if (t_[i_] != '"') fail("string expected"); i_++; std::string r;
    while (i_ < t_.size() && t_[i_] != '"') {
      char c = t_[i_++];
      if (c != '\\') { r += c; continue; }
      char e = t_[i_++];
      switch (e) { case 'n': r += '\n'; break; case 't': r += '\t'; break; case 'r': r += '\r'; break; case 'b': r += '\b'; break; case 'f': r += '\f'; break;
        case 'u': { unsigned cp = std::stoul(t_.substr(i_, 4), nullptr, 16); i_ += 4;
          if (cp < 0x80) r += char(cp); else if (cp < 0x800) { r += char(0xC0 | (cp >> 6)); r += char(0x80 | (cp & 0x3F)); }
          else { r += char(0xE0 | (cp >> 12)); r += char(0x80 | ((cp >> 6) & 0x3F)); r += char(0x80 | (cp & 0x3F)); } break; }
        default: r += e; }
    }
    if (i_ >= t_.size()) fail("unterminated string"); i_++; return r;
  }
};

inline std::string quote(const std::string& s) {
  std::string r = "\"";
  for (char c : s) { switch (c) { case '"': r += "\\\""; break; case '\\': r += "\\\\"; break; case '\n': r += "\\n"; break; case '\r': r += "\\r"; break; case '\t': r += "\\t"; break;
      default: if ((unsigned char)c < 0x20) { char b[8]; snprintf(b, sizeof b, "\\u%04x", c); r += b; } else r += c; } }
  return r + "\"";
}
}  // namespace nbjson
