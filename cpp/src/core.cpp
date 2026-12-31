#include "mathcore/core.hpp"
#include <algorithm>
#include <array>
#include <chrono>
#include <cmath>
#include <ctime>
#include <functional>
#include <set>
#include <sstream>

namespace mathcore {
namespace {

const char* kLevelNames[5] = {"新卡", "见过", "熟悉", "熟练", "已掌握"};
const std::pair<const char*, const char*> kModules[] = {
    {"limit", "极限"}, {"deriv", "微分"}, {"integral", "积分"}, {"ode", "微分方程"},
    {"apply", "应用"}, {"vector", "向量几何"}, {"mdiff", "多元微分"}, {"mint", "多元积分"}, {"series", "级数"},
    {"la_det", "行列式"}, {"la_matrix", "矩阵运算"}, {"la_rank", "逆矩阵与秩"}, {"la_vector", "向量相关"},
    {"la_system", "线性方程组"}, {"la_eigen", "特征值"}, {"la_diag", "相似对角化"}, {"la_quadratic", "二次型"},
    {"pr_event", "事件概率"}, {"pr_condition", "条件概率"}, {"pr_random", "随机变量"}, {"pr_distribution", "常见分布"},
    {"pr_joint", "二维变量"}, {"pr_numeric", "数字特征"}, {"pr_limit", "极限定理"}, {"pr_sample", "抽样分布"},
    {"pr_estimate", "参数估计"}, {"pr_test", "假设检验"}
};
const std::set<std::string> kReasons = {"calc", "concept", "read", "idea", "care", "time"};

int64_t wallNowMs() {
    return std::chrono::duration_cast<std::chrono::milliseconds>(
        std::chrono::system_clock::now().time_since_epoch()).count();
}

std::tm localTm(int64_t ms) {
    time_t sec = static_cast<time_t>(ms / 1000);
    std::tm tmv{};
    localtime_r(&sec, &tmv);
    return tmv;
}

// Howard Hinnant civil calendar algorithms
int64_t daysFromCivil(int y, unsigned m, unsigned d) {
    y -= m <= 2;
    const int era = (y >= 0 ? y : y - 399) / 400;
    const unsigned yoe = static_cast<unsigned>(y - era * 400);
    const unsigned doy = (153 * (m + (m > 2 ? -3 : 9)) + 2) / 5 + d - 1;
    const unsigned doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    return era * 146097 + static_cast<int>(doe) - 719468;
}

bool parseDate(const std::string& s, int64_t& outDays) {
    if (s.size() != 10 || s[4] != '-' || s[7] != '-') return false;
    try {
        int y = std::stoi(s.substr(0, 4));
        unsigned m = static_cast<unsigned>(std::stoul(s.substr(5, 2)));
        unsigned d = static_cast<unsigned>(std::stoul(s.substr(8, 2)));
        if (m < 1 || m > 12 || d < 1 || d > 31) return false;
        outDays = daysFromCivil(y, m, d);
        return true;
    } catch (...) { return false; }
}

std::string formatTmDate(const std::tm& t) {
    char buf[64];
    std::snprintf(buf, sizeof(buf), "%04d-%02d-%02d", t.tm_year + 1900, t.tm_mon + 1, t.tm_mday);
    return buf;
}

bool vecHas(const std::vector<std::string>& v, const std::string& s) {
    return std::find(v.begin(), v.end(), s) != v.end();
}
void vecAdd(std::vector<std::string>& v, const std::string& s) {
    if (!vecHas(v, s)) v.push_back(s);
}
void vecRemove(std::vector<std::string>& v, const std::string& s) {
    v.erase(std::remove(v.begin(), v.end(), s), v.end());
}

json defaultSettings() {
    return json{
        {"examDate", ""}, {"theme", "light"}, {"pure", false}, {"chapter", "ch1"},
        {"formulaOn", true}, {"mapsMode", "map"}, {"sidebarCollapsed", false},
        {"flyOn", true}, {"quoteOn", false}, {"palette", "sky"}, {"fontScale", 1.0}, {"dailyGoal", 20}, {"introSeen", false}
    };
}

json unwrap(const json& v) {
    if (!v.is_string()) return v;
    std::string s = v.get<std::string>();
    auto pos = s.find_first_not_of(" \t\r\n");
    if (pos == std::string::npos) return v;
    char c = s[pos];
    if (c == '{' || c == '[' || c == '"' || s.compare(pos, 4, "true") == 0 ||
        s.compare(pos, 5, "false") == 0 || s.compare(pos, 4, "null") == 0 ||
        (c >= '0' && c <= '9') || c == '-') {
        try { return json::parse(s); } catch (...) {}
    }
    return v;
}

bool asBool(const json& v, bool def = false) {
    json u = unwrap(v);
    if (u.is_boolean()) return u.get<bool>();
    if (u.is_number()) return u.get<double>() != 0;
    if (u.is_string()) { auto s = u.get<std::string>(); if (s == "true" || s == "1") return true; if (s == "false" || s == "0") return false; }
    return def;
}

std::vector<std::string> asStringVec(const json& v) {
    std::vector<std::string> out;
    json u = unwrap(v);
    if (u.is_array()) {
        for (const auto& x : u) {
            if (x.is_string()) out.push_back(x.get<std::string>());
            else if (x.is_number()) out.push_back(std::to_string(x.get<int64_t>()));
        }
    } else if (u.is_object()) {
        for (auto it = u.begin(); it != u.end(); ++it) if (asBool(it.value())) out.push_back(it.key());
    }
    std::vector<std::string> uniq;
    for (const auto& s : out) vecAdd(uniq, s);
    return uniq;
}

std::string lowerAscii(std::string s) {
    for (char& c : s) if (c >= 'A' && c <= 'Z') c = static_cast<char>(c - 'A' + 'a');
    return s;
}

std::string normalizeAnswer(const std::string& raw) {
    std::string s;
    s.reserve(raw.size());
    auto replaceAll = [](std::string str, const std::string& a, const std::string& b) {
        size_t p = 0;
        while ((p = str.find(a, p)) != std::string::npos) { str.replace(p, a.size(), b); p += b.size(); }
        return str;
    };
    std::string t = replaceAll(raw, "\\left", "");
    t = replaceAll(t, "\\right", "");
    t = replaceAll(t, "\\!", "");
    t = replaceAll(t, "\\dfrac", "\\frac");
    t = replaceAll(t, "\\tfrac", "\\frac");
    t = replaceAll(t, "$", "");
    // Strip spaces and normalize common full-width / unicode characters
    const std::string fullMinus = "\xE2\x88\x92"; // −
    t = replaceAll(t, fullMinus, "-");
    for (size_t i = 0; i < t.size(); ++i) {
        unsigned char c = static_cast<unsigned char>(t[i]);
        if (c == ' ' || c == '\t' || c == '\n' || c == '\r') continue;
        if (t.compare(i, 3, "\xEF\xBC\x88") == 0) { s += '('; i += 2; continue; } // （
        if (t.compare(i, 3, "\xEF\xBC\x89") == 0) { s += ')'; i += 2; continue; } // ）
        if (t.compare(i, 3, "\xEF\xBC\x8C") == 0) { s += ','; i += 2; continue; } // ，
        s += static_cast<char>(c);
    }
    return lowerAscii(s);
}

bool parseFractionNumber(const std::string& s, double& out) {
    if (s.empty() || s.size() > 64) return false;
    try {
        size_t pos = 0;
        size_t slash = s.find('/');
        if (slash == std::string::npos) {
            double v = std::stod(s, &pos);
            if (pos != s.size()) return false;
            out = v;
            return std::isfinite(out);
        }
        std::string a = s.substr(0, slash), b = s.substr(slash + 1);
        if (b.find('/') != std::string::npos) return false;
        size_t pa = 0, pb = 0;
        double va = std::stod(a, &pa), vb = std::stod(b, &pb);
        if (pa != a.size() || pb != b.size() || vb == 0) return false;
        out = va / vb;
        return std::isfinite(out);
    } catch (...) { return false; }
}

bool gradeAgainstAns(const std::string& userText, const json& ans, const std::string& ansText);

json gradeOneMockEntry(const json& it, const json& a) {
    bool ok = false, answered = false, selfPending = false;
    if (!a.is_null() && !a.is_discarded()) {
        if (a.is_object()) {
            if (a.contains("paperDone") && a["paperDone"].is_boolean() && a["paperDone"].get<bool>()) {
                answered = true;
                if (a.contains("selfOk") && a["selfOk"].is_boolean()) ok = a["selfOk"].get<bool>();
                else selfPending = true;
            } else if (a.contains("ok") && a["ok"].is_boolean()) { ok = a["ok"].get<bool>(); answered = true; }
            else if (a.contains("sel") && a["sel"].is_number_integer()) {
                answered = true; int sel = a["sel"].get<int>();
                if (it.contains("answer") && it["answer"].is_number_integer()) ok = (sel == it["answer"].get<int>());
                else if (it.contains("answer") && it["answer"].is_string()) {
                    std::string as = it["answer"].get<std::string>();
                    if (as.size() == 1 && as[0] >= 'A' && as[0] <= 'Z') ok = (sel == as[0] - 'A');
                    else if (as.size() == 1 && as[0] >= 'a' && as[0] <= 'z') ok = (sel == as[0] - 'a');
                }
            } else if (a.contains("text") && a["text"].is_string() && !a["text"].get<std::string>().empty()) {
                answered = true; ok = gradeAgainstAns(a["text"].get<std::string>(), it.value("ans", json(nullptr)), it.value("ansText", std::string{}));
            }
        }
    }
    return {{"ok", ok}, {"answered", answered}, {"selfPending", selfPending}};
}

std::string qidOf(const json& q) {
    if (q.contains("id") && !q["id"].is_null()) {
        if (q["id"].is_string()) return q["id"].get<std::string>();
        return std::to_string(q["id"].get<int64_t>());
    }
    if (q.contains("sid") && !q["sid"].is_null()) {
        if (q["sid"].is_string()) return q["sid"].get<std::string>();
        return std::to_string(q["sid"].get<int64_t>());
    }
    std::string text = q.value("q", std::string{});
    return text.substr(0, std::min<size_t>(20, text.size()));
}

bool gradeAgainstAns(const std::string& userText, const json& ans, const std::string& ansText = "") {
    std::string u = normalizeAnswer(userText);
    if (u.empty()) return false;
    double uv;
    bool uNum = parseFractionNumber(u, uv);
    auto matchOne = [&](const json& a) -> bool {
        std::string target = normalizeAnswer(a.is_string() ? a.get<std::string>() : a.dump());
        if (target == u) return true;
        double tv;
        if (uNum && parseFractionNumber(target, tv)) return std::abs(uv - tv) < 1e-6;
        return false;
    };
    if (ans.is_array()) {
        for (const auto& a : ans) if (matchOne(a)) return true;
        return false;
    }
    if (!ans.is_null()) return matchOne(ans);
    if (!ansText.empty()) return matchOne(json(ansText));
    return false;
}

} // namespace

State::State() : settings(defaultSettings()) {}

json State::toJson(int64_t revision) const {
    json masteredJ = json::object();
    for (const auto& [k, v] : mastered) if (v) masteredJ[k] = true;
    json recordsJ = json::object();
    for (const auto& [k, r] : records) recordsJ[k] = {{"ok", r.ok}, {"time", r.time}};
    json wronghitsJ = json::object();
    for (const auto& [k, v] : wronghits) wronghitsJ[k] = v;
    json fcJ = json::object();
    for (const auto& [k, c] : fc) fcJ[k] = {{"lvl", c.lvl}, {"ts", c.ts}};
    json notesJ = json::object();
    for (const auto& [k, v] : notes) notesJ[k] = v;
    json reasonsJ = json::object();
    for (const auto& [k, v] : reasons) reasonsJ[k] = v;

    return json{
        {"schemaVersion", kSchemaVersion}, {"revision", revision},
        {"mastered", masteredJ}, {"records", recordsJ}, {"wrong", wrong}, {"fav", fav},
        {"studyDone", studyDone}, {"checkins", checkins}, {"wronghits", wronghitsJ},
        {"mockhist", mockhist}, {"mocksave", mocksave}, {"mocklast", mocklast}, {"fc", fcJ},
        {"notes", notesJ}, {"reasons", reasonsJ}, {"settings", settings}
    };
}

State State::fromJson(const json& j) {
    State s;
    if (!j.is_object()) throw DomainError("INVALID_STATE", "状态快照必须是对象");
    if (j.value("schemaVersion", 1) > kSchemaVersion) throw DomainError("UNSUPPORTED_SCHEMA", "备份版本高于当前内核支持的版本");
    if (j.contains("mastered")) {
        if (j["mastered"].is_array()) {
            for (const auto& k : j["mastered"]) { if (k.is_string()) s.mastered[k.get<std::string>()] = true; }
        } else if (j["mastered"].is_object()) {
            for (auto it = j["mastered"].begin(); it != j["mastered"].end(); ++it) { if (asBool(it.value())) s.mastered[it.key()] = true; }
        }
    }
    if (j.contains("records") && j["records"].is_object()) {
        for (auto it = j["records"].begin(); it != j["records"].end(); ++it) {
            json v = unwrap(it.value());
            if (v.is_object()) s.records[it.key()] = {asBool(v.value("ok", false)), v.value("time", int64_t{0})};
            else if (v.is_boolean()) s.records[it.key()] = {v.get<bool>(), 0};
        }
    }
    s.wrong = j.contains("wrong") ? asStringVec(j["wrong"]) : std::vector<std::string>{};
    s.fav = j.contains("fav") ? asStringVec(j["fav"]) : std::vector<std::string>{};
    s.studyDone = j.contains("studyDone") ? asStringVec(j["studyDone"]) : std::vector<std::string>{};
    s.checkins = j.contains("checkins") ? asStringVec(j["checkins"]) : std::vector<std::string>{};
    if (j.contains("wronghits") && unwrap(j["wronghits"]).is_object()) {
        json wh = unwrap(j["wronghits"]);
        for (auto it = wh.begin(); it != wh.end(); ++it) {
            if (it.value().is_number()) s.wronghits[it.key()] = it.value().get<int>();
            else if (it.value().is_string()) try { s.wronghits[it.key()] = std::stoi(it.value().get<std::string>()); } catch (...) {}
        }
    }
    if (j.contains("mockhist") && unwrap(j["mockhist"]).is_array()) {
        s.mockhist = unwrap(j["mockhist"]);
        if (s.mockhist.size() > 30) s.mockhist = json(std::vector<json>(s.mockhist.end() - 30, s.mockhist.end()));
    }
    if (j.contains("mocksave")) s.mocksave = unwrap(j["mocksave"]);
    if (j.contains("mocklast")) s.mocklast = unwrap(j["mocklast"]);
    if (j.contains("fc") && unwrap(j["fc"]).is_object()) {
        json fc = unwrap(j["fc"]);
        for (auto it = fc.begin(); it != fc.end(); ++it) {
            if (it.value().is_object()) s.fc[it.key()] = {std::clamp(it.value().value("lvl", 0), 0, 4), it.value().value("ts", int64_t{0})};
        }
    }
    if (j.contains("notes") && unwrap(j["notes"]).is_object()) {
        json n = unwrap(j["notes"]);
        for (auto it = n.begin(); it != n.end(); ++it) if (it.value().is_string()) s.notes[it.key()] = it.value().get<std::string>();
    }
    if (j.contains("reasons") && unwrap(j["reasons"]).is_object()) {
        json r = unwrap(j["reasons"]);
        for (auto it = r.begin(); it != r.end(); ++it) {
            json v = unwrap(it.value());
            if (v.is_object() && v.value("r", std::string{}) != "") {
                if (kReasons.count(v.value("r", std::string{}))) s.reasons[it.key()] = v;
            } else if (v.is_string() && kReasons.count(v.get<std::string>())) {
                s.reasons[it.key()] = {{"r", v.get<std::string>()}, {"ts", 0}};
            }
        }
    }
    s.settings = defaultSettings();
    if (j.contains("settings") && j["settings"].is_object()) {
        // Use a temporary Engine-like validation via manual merge of known keys
        State tmp;
        for (auto it = j["settings"].begin(); it != j["settings"].end(); ++it) {
            const std::string& k = it.key();
            try {
                if (k == "theme" && it.value().is_string()) {
                    std::string t = it.value().get<std::string>();
                    if (t == "light" || t == "dark" || t == "system") tmp.settings[k] = t;
                } else if (k == "examDate" && it.value().is_string()) tmp.settings[k] = it.value();
                else if (k == "palette" && it.value().is_string()) {
                    const std::string p = it.value().get<std::string>();
                    if (p == "sky" || p == "ink" || p == "orbit") tmp.settings[k] = p;
                }
                else if (k == "fontScale" && it.value().is_number()) tmp.settings[k] = std::clamp(it.value().get<double>(), 0.85, 1.3);
                else if (k == "dailyGoal" && it.value().is_number_integer()) tmp.settings[k] = std::clamp(it.value().get<int>(), 1, 500);
                else if (tmp.settings.contains(k) && tmp.settings[k].is_boolean() && it.value().is_boolean()) tmp.settings[k] = it.value();
                else if (tmp.settings.contains(k) && tmp.settings[k].is_string() && it.value().is_string()) tmp.settings[k] = it.value();
            } catch (...) {}
        }
        s.settings = tmp.settings;
    }
    return s;
}


bool Engine::remapQuestionIdsImpl() {
    if (!dedupAlias_.is_object() || dedupAlias_.empty() || qById_.empty()) return false;
    std::map<std::string, std::string> pairs;
    for (auto it = dedupAlias_.begin(); it != dedupAlias_.end(); ++it) {
        if (!it.value().is_string()) continue;
        std::string oldId = it.key();
        std::string cur = it.value().get<std::string>();
        for (int step = 0; step < 8; ++step) {
            auto nit = dedupAlias_.find(cur);
            if (nit == dedupAlias_.end() || !nit.value().is_string()) break;
            std::string nxt = nit.value().get<std::string>();
            if (nxt == cur) break;
            cur = nxt;
        }
        if (oldId.empty() || cur.empty() || oldId == cur) continue;
        if (!qById_.count(cur)) continue;
        pairs[oldId] = cur;
    }
    if (pairs.empty()) return false;
    bool changed = false;

    for (const auto& [oldId, keepId] : pairs) {
        auto oit = state_.records.find(oldId);
        if (oit == state_.records.end()) continue;
        Record rec = oit->second;
        auto kit = state_.records.find(keepId);
        if (kit == state_.records.end() || kit->second.time < rec.time) state_.records[keepId] = rec;
        state_.records.erase(oit);
        changed = true;
    }

    auto remapVec = [&](std::vector<std::string>& v) {
        bool ch = false;
        for (auto& s : v) {
            auto it = pairs.find(s);
            if (it != pairs.end()) { s = it->second; ch = true; }
        }
        std::vector<std::string> uniq;
        uniq.reserve(v.size());
        for (const auto& s : v) if (!vecHas(uniq, s)) uniq.push_back(s);
        if (uniq.size() != v.size()) ch = true;
        if (ch) v.swap(uniq);
    };
    remapVec(state_.wrong);
    remapVec(state_.fav);

    for (const auto& [oldId, keepId] : pairs) {
        auto nit = state_.notes.find(oldId);
        if (nit != state_.notes.end()) {
            if (!state_.notes.count(keepId)) state_.notes[keepId] = nit->second;
            else if (!nit->second.empty() && state_.notes[keepId].find(nit->second) == std::string::npos)
                state_.notes[keepId] += "\n" + nit->second;
            state_.notes.erase(nit);
            changed = true;
        }
        auto rit = state_.reasons.find(oldId);
        if (rit != state_.reasons.end()) {
            if (!state_.reasons.count(keepId)) state_.reasons[keepId] = rit->second;
            state_.reasons.erase(rit);
            changed = true;
        }
        auto wit = state_.wronghits.find(oldId);
        if (wit != state_.wronghits.end()) {
            int hv = wit->second;
            if (!state_.wronghits.count(keepId) || state_.wronghits[keepId] < hv) state_.wronghits[keepId] = hv;
            state_.wronghits.erase(wit);
            changed = true;
        }
    }

    if (state_.mocksave.is_object() && state_.mocksave.contains("qs") && state_.mocksave["qs"].is_array()) {
        for (auto& q : state_.mocksave["qs"]) {
            if (q.is_object() && q.contains("id")) {
                std::string qid = q["id"].is_string() ? q["id"].get<std::string>()
                    : (q["id"].is_number() ? std::to_string(q["id"].get<int64_t>()) : std::string{});
                auto it = pairs.find(qid);
                if (it != pairs.end()) { q["id"] = it->second; changed = true; }
            }
        }
    }
    return changed;
}

int64_t Engine::nowMs(const json& params) const {
    if (params.is_object() && params.contains("nowMs") && params["nowMs"].is_number()) return params["nowMs"].get<int64_t>();
    return fixedClockMs_ > 0 ? fixedClockMs_ : wallNowMs();
}

std::string Engine::todayStr(int64_t nowMs) const { return formatTmDate(localTm(nowMs)); }

void Engine::checkin(int64_t nowMs) {
    std::string t = todayStr(nowMs);
    vecAdd(state_.checkins, t);
    std::sort(state_.checkins.begin(), state_.checkins.end());
}

void Engine::applySetting(const std::string& key, const json& value) {
    static const std::map<std::string, std::string> types = {
        {"examDate","string"},{"theme","string"},{"pure","boolean"},{"chapter","string"},
        {"formulaOn","boolean"},{"mapsMode","string"},{"sidebarCollapsed","boolean"},
        {"palette","string"},
        {"flyOn","boolean"},{"quoteOn","boolean"},{"fontScale","number"},{"dailyGoal","integer"},{"introSeen","boolean"}
    };
    auto it = types.find(key);
    if (it == types.end()) throw DomainError("UNKNOWN_SETTING", "不支持的设置项: " + key);
    const std::string& kind = it->second;
    if (kind == "boolean" && !value.is_boolean()) throw DomainError("INVALID_SETTING_VALUE", key + " 必须为布尔值");
    if (kind == "string" && !value.is_string()) throw DomainError("INVALID_SETTING_VALUE", key + " 必须为字符串");
    if ((kind == "number" || kind == "integer") && !value.is_number()) throw DomainError("INVALID_SETTING_VALUE", key + " 必须为数字");
    if (key == "theme") {
        std::string t = value.get<std::string>();
        if (t != "light" && t != "dark" && t != "system") throw DomainError("INVALID_THEME", "theme 只能是 light/dark/system");
    }
    if (key == "palette") {
        std::string p = value.get<std::string>();
        if (p != "sky" && p != "ink" && p != "orbit") throw DomainError("INVALID_PALETTE", "palette 只能是 sky/ink/orbit");
    }
    if (key == "examDate" && value.get<std::string>() != "") {
        int64_t d; if (!parseDate(value.get<std::string>(), d)) throw DomainError("INVALID_DATE", "考试日期格式须为 YYYY-MM-DD");
    }
    if (key == "fontScale") state_.settings[key] = std::clamp(value.get<double>(), 0.85, 1.3);
    else if (key == "dailyGoal") state_.settings[key] = std::clamp(value.get<int>(), 1, 500);
    else state_.settings[key] = value;
}

json Engine::migrateLegacy(const json& params) {
    const json raw = params.contains("legacy") ? params["legacy"] : (params.contains("store") ? params["store"] : params);
    if (!raw.is_object()) throw DomainError("INVALID_LEGACY", "legacy 数据必须是键值对象");
    bool replace = params.value("replace", true);
    if (replace) state_ = State();

    json migrated = json::array(), warnings = json::array();
    auto get = [&](const std::string& k) -> json {
        auto it = raw.find(k);
        return it == raw.end() ? json(nullptr) : unwrap(it.value());
    };
    auto note = [&](const std::string& k) { if (raw.contains(k)) migrated.push_back(k); };

    if (raw.contains("v2_mastered")) {
        auto arr = asStringVec(raw["v2_mastered"]);
        for (const auto& k : arr) state_.mastered[k] = true;
        note("v2_mastered");
    }
    if (raw.contains("v2_records")) {
        json r = get("v2_records");
        if (r.is_object()) {
            for (auto it = r.begin(); it != r.end(); ++it) {
                if (it.value().is_object()) state_.records[it.key()] = {asBool(it.value().value("ok", false)), it.value().value("time", int64_t{0})};
            }
            note("v2_records");
        } else warnings.push_back("v2_records 非对象，已跳过");
    }
    if (raw.contains("v2_wrong")) { state_.wrong = asStringVec(raw["v2_wrong"]); note("v2_wrong"); }
    if (raw.contains("v2_fav")) { state_.fav = asStringVec(raw["v2_fav"]); note("v2_fav"); }
    if (raw.contains("v2_studyDone")) { state_.studyDone = asStringVec(raw["v2_studyDone"]); note("v2_studyDone"); }
    if (raw.contains("v2_checkins")) { state_.checkins = asStringVec(raw["v2_checkins"]); std::sort(state_.checkins.begin(), state_.checkins.end()); note("v2_checkins"); }
    if (raw.contains("v2_wronghits")) {
        json wh = get("v2_wronghits");
        if (wh.is_object()) for (auto it = wh.begin(); it != wh.end(); ++it) if (it.value().is_number_integer()) state_.wronghits[it.key()] = it.value().get<int>();
        note("v2_wronghits");
    }
    if (raw.contains("v2_mockhist")) { json h = get("v2_mockhist"); if (h.is_array()) state_.mockhist = h.size() > 30 ? json(std::vector<json>(h.end() - 30, h.end())) : h; note("v2_mockhist"); }
    if (raw.contains("v2_mocksave")) { state_.mocksave = get("v2_mocksave"); note("v2_mocksave"); }
    if (raw.contains("v2_fc")) {
        json fc = get("v2_fc");
        if (fc.is_object()) for (auto it = fc.begin(); it != fc.end(); ++it) if (it.value().is_object()) state_.fc[it.key()] = {std::clamp(it.value().value("lvl", 0), 0, 4), it.value().value("ts", int64_t{0})};
        note("v2_fc");
    }
    if (raw.contains("v2_notes")) {
        json n = get("v2_notes");
        if (n.is_object()) for (auto it = n.begin(); it != n.end(); ++it) if (it.value().is_string()) state_.notes[it.key()] = it.value();
        note("v2_notes");
    }
    if (raw.contains("v2_reasons")) {
        json rs = get("v2_reasons");
        if (rs.is_object()) for (auto it = rs.begin(); it != rs.end(); ++it) {
            if (it.value().is_object() && kReasons.count(it.value().value("r", std::string{}))) state_.reasons[it.key()] = it.value();
        }
        note("v2_reasons");
    }
    const std::map<std::string, std::string> settingKeys = {
        {"v2_examdate", "examDate"}, {"v2_theme", "theme"}, {"v2_pure", "pure"},
        {"v2_chapter", "chapter"}, {"v2_formulaOn", "formulaOn"}, {"v2_maps_mode", "mapsMode"},
        {"v2_sidebarCollapsed", "sidebarCollapsed"}
    };
    for (const auto& [vk, sk] : settingKeys) {
        if (!raw.contains(vk)) continue;
        json v = get(vk);
        if (state_.settings[sk].is_boolean()) v = asBool(v, state_.settings[sk].get<bool>());
        if (state_.settings[sk].is_string() && !v.is_string()) v = v.is_null() ? json("") : json(v.dump());
        try { applySetting(sk, v); } catch (const std::exception& e) { warnings.push_back(std::string(vk) + ": " + e.what()); }
        note(vk);
    }
    if (raw.contains("v2_flyOn")) { try { applySetting("flyOn", asBool(get("v2_flyOn"))); note("v2_flyOn"); } catch (...) {} }
    if (raw.contains("v2_flyOff") && !raw.contains("v2_flyOn")) { applySetting("flyOn", !asBool(get("v2_flyOff"), true)); note("v2_flyOff"); }

    remapQuestionIdsImpl();
    bump();
    return {{"migratedKeys", migrated}, {"warnings", warnings}, {"migratedCount", migrated.size()},
            {"summary", {{"records", state_.records.size()}, {"wrong", state_.wrong.size()}, {"fav", state_.fav.size()},
                         {"mastered", state_.mastered.size()}, {"fcCards", state_.fc.size()}, {"notes", state_.notes.size()}}}};
}

json Engine::filterQuestions(const json& p) {
    if (!p.is_object()) throw DomainError("INVALID_PARAMS", "filterQuestions 参数须为对象");
    std::string topic = p.value("topic", std::string{"all"});
    std::string subject = p.value("subject", std::string{"all"});
    std::string type = p.value("type", std::string{"all"});
    std::string course = p.value("course", std::string{"all"});
    int diff = p.value("diff", 0);
    std::string query = lowerAscii(p.value("query", std::string{}));
    bool wrongOnly = p.value("wrongOnly", false), favOnly = p.value("favOnly", false);
    std::string status = p.value("status", std::string{"all"});
    int offset = std::max(0, p.value("offset", 0));
    int limit = p.value("limit", 60);
    std::vector<std::string> explicitIds = p.contains("ids") && p["ids"].is_array() ? asStringVec(p["ids"]) : std::vector<std::string>{};
    std::vector<std::string> kpIds = p.contains("kpIds") && p["kpIds"].is_array() ? asStringVec(p["kpIds"]) : std::vector<std::string>{};
    bool hasExplicit = p.contains("ids") && p["ids"].is_array();

    std::vector<std::string> candidates;
    auto accept = [&](const json& q, const std::string& id) {
        if (topic != "all" && q.value("topic", std::string{}) != topic) return;
        if (subject != "all" && q.value("subject", std::string{"calculus"}) != subject) return;
        if (diff != 0 && q.value("diff", 0) != diff) return;
        if (type != "all" && q.value("type", std::string{}) != type) return;
        std::string qc = q.value("course", std::string{"both"});
        if (course != "all" && qc != "both" && qc != course) return;
        if (wrongOnly && !vecHas(state_.wrong, id)) return;
        if (favOnly && !vecHas(state_.fav, id)) return;
        // V5.1：按规范知识点 id 过滤（知识页「练这一节」）
        if (!kpIds.empty()) {
            auto kit = q.find("kpIds");
            bool hit = false;
            if (kit != q.end() && kit->is_array()) for (const auto& kv : *kit) if (kv.is_string() && vecHas(kpIds, kv.get<std::string>())) { hit = true; break; }
            if (!hit) return;
        }
        // V5.1 已做/未做状态：untried=无记录；done=有记录；wrong=曾答错且还没做对；correct=已答对
        if (status != "all") {
            auto recIt = state_.records.find(id);
            bool hasRec = recIt != state_.records.end();
            bool okRec = hasRec && recIt->second.ok;
            if (status == "untried" && hasRec) return;
            if (status == "done" && !hasRec) return;
            if (status == "wrong" && !(hasRec && !okRec)) return;
            if (status == "correct" && !okRec) return;
        }
        if (!query.empty()) {
            std::string hay = id + " " + q.value("q", std::string{}) + " " + q.value("kp", std::string{});
            if (lowerAscii(hay).find(query) == std::string::npos) return;
        }
        candidates.push_back(id);
    };

    if (hasExplicit) {
        for (const auto& id : explicitIds) {
            auto it = qById_.find(id);
            if (it != qById_.end()) accept(questions_[it->second], id);
        }
    } else {
        for (size_t i = 0; i < questions_.size(); ++i) accept(questions_[i], qidOf(questions_[i]));
    }
    int total = static_cast<int>(candidates.size());
    json ids = json::array();
    if (offset < total) {
        int end = limit <= 0 ? total : std::min(total, offset + limit);
        for (int i = offset; i < end; ++i) ids.push_back(candidates[static_cast<size_t>(i)]);
    }
    return {{"total", total}, {"ids", ids}, {"offset", offset}};
}

json Engine::stats(int64_t nowMs) const {
    int totalQ = static_cast<int>(questions_.size());
    int done = 0, right = 0, todayDone = 0, weekDone = 0;
    std::string today = todayStr(nowMs);
    for (const auto& [id, r] : state_.records) {
        ++done; if (r.ok) ++right;
        if (todayStr(r.time) == today) ++todayDone;
        if (r.time >= nowMs - 7LL * 86400000LL) ++weekDone;
    }
    json modStats = json::array();
    for (const auto& [key, label] : kModules) {
        int mt = 0, md = 0, mr = 0;
        for (const auto& q : questions_) {
            if (q.value("topic", std::string{}) != key) continue;
            ++mt;
            auto it = state_.records.find(qidOf(q));
            if (it != state_.records.end()) { ++md; if (it->second.ok) ++mr; }
        }
        int rate = md ? static_cast<int>(std::lround(100.0 * mr / md)) : 0;
        modStats.push_back({{"topic", key}, {"name", label}, {"total", mt}, {"done", md}, {"right", mr}, {"rate", rate}});
    }
    int fcMastered = 0;
    json fcLevels = {0, 0, 0, 0, 0};
    for (const auto& [k, c] : state_.fc) { int lv = std::clamp(c.lvl, 0, 4); fcLevels[lv] = fcLevels[lv].get<int>() + 1; if (lv >= 4) ++fcMastered; }

    // streak from sorted unique checkins ending today or yesterday
    int streak = 0, bestStreak = 0, runStreak = 0;
    if (!state_.checkins.empty()) {
        std::set<int64_t> days;
        for (const auto& s : state_.checkins) { int64_t d; if (parseDate(s, d)) days.insert(d); }
        int64_t todayDays; parseDate(today, todayDays);
        int64_t cur = days.count(todayDays) ? todayDays : todayDays - 1;
        while (days.count(cur)) { ++streak; --cur; }
        int64_t prevDay = -999999999;
        for (int64_t d : days) { runStreak = (d == prevDay + 1) ? runStreak + 1 : 1; prevDay = d; if (runStreak > bestStreak) bestStreak = runStreak; }
    }

    int daysToExam = 0; bool hasExam = false;
    std::string examDate = state_.settings.value("examDate", std::string{});
    if (!examDate.empty()) {
        int64_t target, todayDays;
        if (parseDate(examDate, target) && parseDate(today, todayDays)) { daysToExam = static_cast<int>(target - todayDays); hasExam = true; }
    }
    json reasonDist = json::object();
    for (const auto& r : kReasons) reasonDist[r] = 0;
    for (const auto& [k, v] : state_.reasons) {
        std::string rk = v.value("r", std::string{});
        if (reasonDist.contains(rk)) reasonDist[rk] = reasonDist[rk].get<int>() + 1;
    }
    std::map<std::string, std::array<int,3>> kpAgg; // total, attempted, right
    for (const auto& q : questions_) {
        std::string kp = q.value("kp", std::string{});
        if (kp.empty()) kp = q.value("topic", std::string{"综合"});
        std::string id = qidOf(q);
        auto& a = kpAgg[kp]; a[0]++;
        auto rit = state_.records.find(id);
        if (rit != state_.records.end()) { a[1]++; if (rit->second.ok) a[2]++; }
    }
    std::vector<json> kpList;
    for (const auto& [kp, a] : kpAgg) {
        int rate = a[1] ? static_cast<int>(std::lround(100.0 * a[2] / a[1])) : 0;
        int lv = a[1] == 0 ? 0 : (rate >= 85 ? 4 : rate >= 60 ? 3 : rate >= 30 ? 2 : 1);
        kpList.push_back({{"kp", kp}, {"total", a[0]}, {"attempted", a[1]}, {"right", a[2]}, {"rate", rate}, {"lv", lv}});
    }
    std::sort(kpList.begin(), kpList.end(), [](const json& a, const json& b) {
        int fa = a["attempted"].get<int>() - a["right"].get<int>(), fb = b["attempted"].get<int>() - b["right"].get<int>();
        if (fa != fb) return fa > fb;
        return a["attempted"].get<int>() > b["attempted"].get<int>();
    });
    json kpStats = json::array(); for (const auto& x : kpList) kpStats.push_back(x);
    return json{
        {"totalQ", totalQ}, {"done", done}, {"right", right}, {"rate", done ? static_cast<int>(std::lround(100.0 * right / done)) : 0},
        {"wrongCount", state_.wrong.size()}, {"favCount", state_.fav.size()},
        {"todayDone", todayDone}, {"weekDone", weekDone}, {"checkinCount", state_.checkins.size()}, {"streakDays", streak}, {"bestStreak", bestStreak},
        {"masteredCount", state_.mastered.size()}, {"studyDoneCount", state_.studyDone.size()},
        {"moduleStats", modStats}, {"kpStats", kpStats}, {"reasonDist", reasonDist},
        {"fcLearned", state_.fc.size()}, {"fcMastered", fcMastered}, {"fcLevels", fcLevels},
        {"examDate", examDate}, {"hasExamDate", hasExam}, {"daysToExam", daysToExam},
        {"dailyGoal", state_.settings.value("dailyGoal", 20)}
    };
}

json Engine::recordAnswerImpl(const std::string& id, bool ok, const std::string& mode, int64_t now) {
    if (id.empty()) throw DomainError("INVALID_ID", "题目 id 不能为空");
    state_.records[id] = {ok, now};
    checkin(now);
    bool removed = false;
    int hit = 0;
    if (mode == "wrong") {
        hit = ok ? (state_.wronghits.count(id) ? state_.wronghits[id] + 1 : 1) : 0;
        state_.wronghits[id] = hit;
        if (ok && hit >= 2) { vecRemove(state_.wrong, id); state_.wronghits.erase(id); removed = true; hit = 0; }
        else if (!ok) vecAdd(state_.wrong, id);
    } else {
        if (ok) vecRemove(state_.wrong, id);
        else vecAdd(state_.wrong, id);
    }
    bump();
    return {{"id", id}, {"ok", ok}, {"inWrong", vecHas(state_.wrong, id)}, {"wrongHit", hit}, {"removedFromWrong", removed},
            {"todayDone", stats(now)["todayDone"]}, {"wrongCount", state_.wrong.size()}};
}

json Engine::finishMock(const json& p) {
    if (!p.contains("items") || !p["items"].is_array() || p["items"].empty())
        throw DomainError("INVALID_MOCK", "模考试题列表 items 必须为非空数组");
    const json& items = p["items"];
    json answers = p.contains("answers") ? p["answers"] : json::object();
    int correct = 0;
    json per = json::array();
    for (size_t i = 0; i < items.size(); ++i) {
        const json& it = items[i];
        std::string idx = std::to_string(i);
        json a = answers.contains(idx) ? answers[idx] : (it.contains("id") && answers.contains(it["id"]) ? answers[it["id"].get<std::string>()] : json(nullptr));
        json g = gradeOneMockEntry(it, a);
        bool ok = g["ok"].get<bool>(), answered = g["answered"].get<bool>();
        if (ok) ++correct;
        if (answered) {
            json row = {{"index", i}, {"ok", ok}};
            if (g.value("selfPending", false)) row["selfPending"] = true;
            per.push_back(row);
        } else per.push_back({{"index", i}, {"ok", false}, {"unanswered", true}});
        // 精选转录卷/智能组卷与题库共享题目 ID：已完成的客观题写回同一作答、错题记录。
        // 旧 exam-* 题和未答/待自评题不写题库；主观题在 selfGradeMock 后再记录。
        if (answered && !g.value("selfPending", false) && it.contains("id")) {
            std::string id = it["id"].is_string() ? it["id"].get<std::string>() : (it["id"].is_number_integer() ? std::to_string(it["id"].get<int64_t>()) : std::string{});
            if (!id.empty() && qById_.count(id)) recordAnswerImpl(id, ok, "mock", nowMs(p));
        }
    }
    int total = static_cast<int>(items.size());
    int score = static_cast<int>(std::lround(100.0 * correct / total));
    int64_t startTs = p.value("startTs", nowMs(p));
    int secs = static_cast<int>(std::max<int64_t>(0, (nowMs(p) - startTs) / 1000));
    if (p.contains("elapsedSec") && p["elapsedSec"].is_number_integer()) secs = std::max(0, p["elapsedSec"].get<int>());
    std::string name = p.value("name", std::string{"模拟考"});
    json histItem = {{"date", todayStr(nowMs(p))}, {"paper", name}, {"correct", correct}, {"total", total}, {"score", score}, {"secs", secs}};
    state_.mockhist.push_back(histItem);
    if (state_.mockhist.size() > 30) state_.mockhist = json(std::vector<json>(state_.mockhist.end() - 30, state_.mockhist.end()));
    checkin(nowMs(p));
    state_.mocksave = nullptr;
    json snap = p.contains("snapshot") && p["snapshot"].is_object() ? p["snapshot"] : json::object();
    state_.mocklast = {{"date", todayStr(nowMs(p))}, {"paper", name}, {"score", score}, {"correct", correct},
                       {"total", total}, {"secs", secs}, {"perQuestion", per}, {"snapshot", snap}};
    bump();
    return {{"correct", correct}, {"total", total}, {"score", score}, {"secs", secs}, {"paper", name}, {"perQuestion", per}};
}

json Engine::call(const std::string& method, const json& params) {
    const json emptyObj = json::object();
    const json& p = params.is_null() ? emptyObj : params;
    if (!p.is_object()) throw DomainError("INVALID_PARAMS", "params 必须是 JSON 对象");

    if (method == "getState" || method == "snapshot") return snapshot();
    if (method == "meta") return {{"core", "cpp20"}, {"abiVersion", kAbiVersion}, {"schemaVersion", kSchemaVersion},
        {"revision", revision_}, {"questionCount", questions_.size()}, {"backend", "c++20-engine"}};
    if (method == "setContent") {
        json qs = p.contains("questions") ? p["questions"] : p;
        if (!qs.is_array()) throw DomainError("INVALID_CONTENT", "questions 必须是数组");
        questions_ = qs; qById_.clear();
        for (size_t i = 0; i < qs.size(); ++i) qById_[qidOf(qs[i])] = i;
        if (p.contains("dedupAlias") && p["dedupAlias"].is_object()) dedupAlias_ = p["dedupAlias"];
        if (remapQuestionIdsImpl()) bump();
        return {{"count", qs.size()}};
    }
    if (method == "remapQuestionIds") {
        if (p.contains("alias") && p["alias"].is_object()) dedupAlias_ = p["alias"];
        bool changed = remapQuestionIdsImpl();
        if (changed) bump();
        return {{"changed", changed}, {"state", snapshot()}};
    }
    if (method == "migrateLegacy") { json r = migrateLegacy(p); json rep = r; rep["state"] = snapshot(); return rep; }
    if (method == "submitAnswer") {
        std::string id = p["id"].is_string() ? p["id"].get<std::string>() : (p.contains("id") ? std::to_string(p["id"].get<int64_t>()) : std::string{});
        auto it = qById_.find(id);
        if (id.empty() || it == qById_.end()) throw DomainError("INVALID_ID", "题库中不存在该题 id: " + id);
        const json& q = questions_[it->second];
        std::string type = q.value("type", std::string{"choice"});
        bool ok = false;
        int correctIndex = q.contains("ans") && q["ans"].is_number_integer() ? q["ans"].get<int>() : -1;
        json correctAns = q.contains("ans") ? q["ans"] : json(nullptr);
        if (type == "choice") {
            if (!p.contains("choice") || !p["choice"].is_number_integer()) throw DomainError("INVALID_ANSWER", "选择题需要整数 choice");
            ok = (p["choice"].get<int>() == correctIndex);
        } else if (type == "fill") {
            std::string text = p.value("text", std::string{});
            if (text.empty() && p.contains("ok") && p["ok"].is_boolean()) ok = p["ok"].get<bool>();
            else ok = gradeAgainstAns(text, correctAns, q.value("ansText", std::string{}));
        } else {
            if (!p.contains("ok") || !p["ok"].is_boolean()) throw DomainError("INVALID_ANSWER", "主观题需要自评 ok 布尔值");
            ok = p["ok"].get<bool>();
        }
        std::string mode = p.value("mode", std::string{"bank"});
        json rec = recordAnswerImpl(id, ok, mode, nowMs(p));
        return {{"id", id}, {"ok", ok}, {"correctIndex", correctIndex}, {"correctAns", correctAns}, {"recorded", rec}};
    }
    if (method == "judgeMockAnswer") {
        if (!p.contains("item") || !p["item"].is_object()) throw DomainError("INVALID_PARAMS", "缺少 item");
        json a = p.contains("answerGiven") ? p["answerGiven"] : json(nullptr);
        return gradeOneMockEntry(p["item"], a);
    }
    if (method == "buildFlashQueue") {
        std::vector<std::string> ids = p.contains("ids") ? asStringVec(p["ids"]) : std::vector<std::string>{};
        bool onlyDue = p.value("onlyDue", false);
        int64_t now = nowMs(p);
        const double intervals[5] = {0.0, 1.0, 2.0, 4.0, 7.0};
        std::vector<std::string> fresh, learning, due, masteredList;
        for (const auto& id : ids) {
            auto it = state_.fc.find(id);
            if (it == state_.fc.end() || it->second.ts <= 0) { fresh.push_back(id); continue; }
            int lv = std::clamp(it->second.lvl, 0, 4);
            bool isDue = lv == 0 || (double)(now - it->second.ts) >= intervals[lv] * 86400000.0;
            if (lv >= 4) { if (!onlyDue) masteredList.push_back(id); continue; }
            if (isDue || lv <= 1) due.push_back(id); else learning.push_back(id);
        }
        std::vector<std::string> q = fresh;
        q.insert(q.end(), due.begin(), due.end());
        if (!onlyDue) q.insert(q.end(), learning.begin(), learning.end());
        if (!onlyDue) q.insert(q.end(), masteredList.begin(), masteredList.end());
        json qj = json::array(); for (const auto& x : q) qj.push_back(x);
        return {{"queue", qj}, {"newCount", fresh.size()}, {"dueCount", fresh.size() + due.size()}};
    }
    if (method == "resetFlash") {
        if (!p.value("confirm", false)) throw DomainError("CONFIRM_REQUIRED", "重置闪卡记忆需要 confirm=true");
        state_.fc.clear(); bump(); return {{"reset", true}};
    }
    if (method == "clearRecords") {
        if (!p.value("confirm", false)) throw DomainError("CONFIRM_REQUIRED", "清空刷题进度需要 confirm=true");
        state_.records.clear();
        if (p.value("clearWrong", true)) { state_.wrong.clear(); state_.wronghits.clear(); }
        bump(); return {{"cleared", true}};
    }
    if (method == "resetMastered") {
        if (!p.value("confirm", false)) throw DomainError("CONFIRM_REQUIRED", "重置掌握状态需要 confirm=true");
        state_.mastered.clear(); bump(); return {{"reset", true}};
    }
    if (method == "recordAnswer") {
        if (!p.contains("id") || !p.contains("ok") || !p["ok"].is_boolean()) throw DomainError("INVALID_ANSWER", "recordAnswer 需要 id 与布尔 ok");
        std::string id = p["id"].is_string() ? p["id"].get<std::string>() : std::to_string(p["id"].get<int64_t>());
        json r = recordAnswerImpl(id, p["ok"].get<bool>(), p.value("mode", std::string{"bank"}), nowMs(p));
        return r;
    }
    if (method == "removeWrong") {
        std::string id = p.value("id", std::string{}); vecRemove(state_.wrong, id); state_.wronghits.erase(id); bump();
        return {{"wrongCount", state_.wrong.size()}};
    }
    if (method == "clearWrong") {
        if (!p.value("confirm", false)) throw DomainError("CONFIRM_REQUIRED", "清空错题本需要 confirm=true");
        state_.wrong.clear(); state_.wronghits.clear(); bump(); return {{"wrongCount", 0}};
    }
    if (method == "toggleFav") {
        std::string id = p.value("id", std::string{}); if (id.empty()) throw DomainError("INVALID_ID", "缺少题目 id");
        bool fav = !vecHas(state_.fav, id);
        if (fav) vecAdd(state_.fav, id); else vecRemove(state_.fav, id);
        bump(); return {{"fav", fav}, {"favCount", state_.fav.size()}};
    }
    if (method == "setNote") {
        std::string id = p.value("id", std::string{}); std::string text = p.value("text", std::string{});
        if (text.size() > 20000) throw DomainError("NOTE_TOO_LONG", "笔记不能超过 20000 字节");
        if (text.empty()) state_.notes.erase(id); else state_.notes[id] = text;
        bump(); return {{"id", id}, {"text", text}};
    }
    if (method == "setReason") {
        std::string id = p.value("id", std::string{}), r = p.value("reason", std::string{});
        if (r.empty()) state_.reasons.erase(id);
        else {
            if (!kReasons.count(r)) throw DomainError("INVALID_REASON", "未知错因代码: " + r);
            state_.reasons[id] = {{"r", r}, {"ts", nowMs(p)}};
        }
        bump(); return {{"id", id}, {"reason", r}};
    }
    if (method == "toggleMastered" || method == "setMastered") {
        std::string key = p.value("key", std::string{});
        if (key.empty() && p.contains("ci") && p.contains("ii")) key = std::to_string(p["ci"].get<int>()) + "-" + std::to_string(p["ii"].get<int>());
        if (key.empty()) throw DomainError("INVALID_MASTERED_KEY", "掌握键须为 ci-ii");
        bool val = method == "setMastered" ? p.value("value", true) : !state_.mastered.count(key);
        if (val) state_.mastered[key] = true; else state_.mastered.erase(key);
        bump(); return {{"key", key}, {"mastered", val}};
    }
    if (method == "toggleStudyDone") {
        std::string id = p.value("id", std::string{}); if (id.empty()) throw DomainError("INVALID_ID", "缺少小节 id");
        bool done = !vecHas(state_.studyDone, id);
        if (done) { vecAdd(state_.studyDone, id); checkin(nowMs(p)); } else vecRemove(state_.studyDone, id);
        bump(); return {{"id", id}, {"done", done}};
    }
    if (method == "checkin") {
        int64_t now = nowMs(p); size_t before = state_.checkins.size(); checkin(now); bump();
        return {{"date", todayStr(now)}, {"added", state_.checkins.size() > before}};
    }
    if (method == "gradeCard") {
        std::string id = p.value("id", std::string{}); int grade = p.value("grade", -1);
        if (id.empty()) throw DomainError("INVALID_ID", "缺少闪卡 id");
        if (grade != 0 && grade != 1 && grade != 3) throw DomainError("INVALID_GRADE", "闪卡评分只支持 0(忘了)/1(模糊)/3(记得)");
        FcCard st = state_.fc.count(id) ? state_.fc[id] : FcCard{};
        if (grade == 3) st.lvl = std::min(4, st.lvl + 1);
        else if (grade == 0) st.lvl = 0;
        st.ts = nowMs(p);
        state_.fc[id] = st;
        checkin(st.ts);
        bump();
        return {{"id", id}, {"lvl", st.lvl}, {"ts", st.ts}, {"levelName", kLevelNames[st.lvl]}, {"requeue", grade != 3}};
    }
    if (method == "setSetting") {
        applySetting(p.value("key", std::string{}), p.contains("value") ? p["value"] : json(nullptr));
        bump(); return {{"settings", state_.settings}};
    }
    if (method == "updateSettings") {
        if (!p.contains("settings") || !p["settings"].is_object()) throw DomainError("INVALID_SETTING_VALUE", "settings 须为对象");
        for (auto it = p["settings"].begin(); it != p["settings"].end(); ++it) applySetting(it.key(), it.value());
        bump(); return {{"settings", state_.settings}};
    }
    if (method == "saveMock") {
        state_.mocksave = p.contains("mock") ? p["mock"] : p; bump(); return {{"saved", true}};
    }
    if (method == "clearMockSave") { state_.mocksave = nullptr; bump(); return {{"saved", false}}; }
    if (method == "finishMock") return finishMock(p);
    if (method == "selfGradeMock") {
        if (!state_.mocklast.is_object() || !state_.mocklast.contains("perQuestion") || !state_.mocklast["perQuestion"].is_array())
            throw DomainError("NO_MOCK_REVIEW", "当前没有可自评的模考整卷");
        if (!p.contains("index") || !p["index"].is_number_integer()) throw DomainError("INVALID_PARAMS", "缺少整数 index");
        if (!p.contains("ok") || !p["ok"].is_boolean()) throw DomainError("INVALID_PARAMS", "缺少布尔 ok");
        int idx = p["index"].get<int>();
        auto& pq = state_.mocklast["perQuestion"];
        if (idx < 0 || idx >= static_cast<int>(pq.size())) throw DomainError("INVALID_INDEX", "题目下标越界");
        pq[idx]["ok"] = p["ok"].get<bool>();
        pq[idx]["selfPending"] = false;
        int correct = 0;
        for (const auto& r : pq) if (r.value("ok", false)) ++correct;
        int total = state_.mocklast.value("total", static_cast<int>(pq.size()));
        int score = total > 0 ? static_cast<int>(std::lround(100.0 * correct / total)) : 0;
        state_.mocklast["correct"] = correct;
        state_.mocklast["score"] = score;
        if (!state_.mockhist.empty() && state_.mockhist.back().is_object() &&
            state_.mockhist.back().value("paper", std::string{}) == state_.mocklast.value("paper", std::string{})) {
            state_.mockhist.back()["correct"] = correct;
            state_.mockhist.back()["score"] = score;
        }
        // 纸面作答完成自评后，若是题库同源题则同步同一 ID 的作答与错题状态。
        if (state_.mocklast.contains("snapshot") && state_.mocklast["snapshot"].is_object() &&
            state_.mocklast["snapshot"].contains("qs") && state_.mocklast["snapshot"]["qs"].is_array() &&
            idx < static_cast<int>(state_.mocklast["snapshot"]["qs"].size())) {
            const json& q = state_.mocklast["snapshot"]["qs"][idx];
            if (q.is_object() && q.contains("id")) {
                std::string id = q["id"].is_string() ? q["id"].get<std::string>() : (q["id"].is_number_integer() ? std::to_string(q["id"].get<int64_t>()) : std::string{});
                if (!id.empty() && qById_.count(id)) recordAnswerImpl(id, p["ok"].get<bool>(), "mock", nowMs(p));
            }
        }
        bump();
        return state_.mocklast;
    }
    if (method == "addMockWrong") {
        std::vector<std::string> ids = p.contains("ids") ? asStringVec(p["ids"]) : std::vector<std::string>{};
        int added = 0;
        for (const auto& id : ids) {
            if (id.empty() || !qById_.count(id)) continue;
            if (!vecHas(state_.wrong, id)) { vecAdd(state_.wrong, id); ++added; }
        }
        bump();
        return {{"added", added}, {"wrongCount", state_.wrong.size()}};
    }
    if (method == "filterQuestions") return filterQuestions(p);
    if (method == "stats") return stats(nowMs(p));
    if (method == "exportBackup") {
        json legacy = json::object();
        json mastArr = json::array(); for (const auto& [k, v] : state_.mastered) if (v) mastArr.push_back(k);
        legacy["v2_mastered"] = mastArr;
        json rec = json::object(); for (const auto& [k, r] : state_.records) rec[k] = {{"ok", r.ok}, {"time", r.time}};
        legacy["v2_records"] = rec; legacy["v2_wrong"] = state_.wrong; legacy["v2_fav"] = state_.fav;
        legacy["v2_studyDone"] = state_.studyDone; legacy["v2_checkins"] = state_.checkins;
        legacy["v2_wronghits"] = state_.wronghits; legacy["v2_mockhist"] = state_.mockhist;
        legacy["v2_notes"] = state_.notes;
        json fc = json::object(); for (const auto& [k, c] : state_.fc) fc[k] = {{"lvl", c.lvl}, {"ts", c.ts}};
        legacy["v2_fc"] = fc;
        return {{"format", "math-workbench-backup"}, {"version", 4}, {"exportedAt", nowMs(p)}, {"coreAbi", kAbiVersion},
                {"state", snapshot()}, {"legacyV2", legacy}};
    }
    if (method == "importBackup") {
        if (!p.contains("data")) throw DomainError("INVALID_BACKUP", "缺少 data 字段");
        json data = unwrap(p["data"]);
        if (data.is_string()) data = json::parse(data.get<std::string>());
        json st = data.contains("state") ? data["state"] : data;
        if (data.contains("format") && data["format"].get<std::string>() != "math-workbench-backup")
            throw DomainError("INVALID_BACKUP", "不是本工作台的备份文件");
        State incoming = State::fromJson(st);
        std::string mode = p.value("mode", std::string{"replace"});
        if (mode == "merge") {
            for (const auto& [k, v] : incoming.mastered) if (v) state_.mastered[k] = true;
            for (const auto& [k, r] : incoming.records) if (!state_.records.count(k) || state_.records[k].time < r.time) state_.records[k] = r;
            for (const auto& x : incoming.wrong) vecAdd(state_.wrong, x);
            for (const auto& x : incoming.fav) vecAdd(state_.fav, x);
            for (const auto& x : incoming.studyDone) vecAdd(state_.studyDone, x);
            for (const auto& x : incoming.checkins) vecAdd(state_.checkins, x);
            std::sort(state_.checkins.begin(), state_.checkins.end());
            for (const auto& [k, v] : incoming.notes) state_.notes[k] = v;
            for (const auto& [k, v] : incoming.reasons) state_.reasons[k] = v;
            for (const auto& [k, v] : incoming.fc) state_.fc[k] = v;
            for (const auto& [k, v] : incoming.wronghits) state_.wronghits[k] = v;
        } else if (mode == "replace") state_ = incoming;
        else throw DomainError("INVALID_MODE", "导入模式只能是 replace 或 merge");
        remapQuestionIdsImpl();
        bump(); return {{"mode", mode}, {"state", snapshot()}};
    }
    throw DomainError("METHOD_NOT_FOUND", "未知内核方法: " + method);
}

json Engine::dispatchJson(const std::string& requestJson) {
    json req;
    try { req = json::parse(requestJson); }
    catch (const std::exception& e) {
        return {{"ok", false}, {"rev", revision_}, {"error", {{"code", "INVALID_JSON"}, {"message", std::string("请求 JSON 解析失败: ") + e.what()}}}};
    }
    try {
        if (!req.is_object() || !req.contains("method") || !req["method"].is_string())
            throw DomainError("INVALID_REQUEST", "请求须包含字符串字段 method");
        json params = req.contains("params") ? req["params"] : json::object();
        json data = call(req["method"].get<std::string>(), params);
        return {{"ok", true}, {"rev", revision_}, {"data", data}};
    } catch (const DomainError& e) {
        return {{"ok", false}, {"rev", revision_}, {"error", {{"code", e.code()}, {"message", e.what()}}}};
    } catch (const std::exception& e) {
        return {{"ok", false}, {"rev", revision_}, {"error", {{"code", "INTERNAL_ERROR"}, {"message", e.what()}}}};
    }
}

} // namespace mathcore
