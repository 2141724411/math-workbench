#include "mathcore/core.hpp"
#include <cassert>
#include <iostream>
#include <string>

using json = mathcore::json;

static json call(uint64_t h, const std::string& method, const json& params = json::object()) {
    json req = {{"method", method}, {"params", params}};
    std::string raw = mathcore::mc_dispatch(h, req.dump().c_str());
    json res = json::parse(raw);
    if (!res.value("ok", false)) {
        std::cerr << "call failed: " << method << " -> " << res.dump() << "\n";
        std::abort();
    }
    return res["data"];
}

static json callErr(uint64_t h, const std::string& rawReq) {
    return json::parse(mathcore::mc_dispatch(h, rawReq.c_str()));
}

int main() {
    using namespace mathcore;
    assert(mc_abi_version() == 40000);
    uint64_t h = mc_create();
    assert(h > 0);

    auto meta = call(h, "meta");
    assert(meta["abiVersion"] == 40000 && meta["schemaVersion"] == 4);
    json qs = json::array({
        {{"id", 1}, {"type", "choice"}, {"ans", 1}, {"topic", "limit"}, {"diff", 1}, {"course", "both"}, {"q", "sin3x/x"}, {"kp", "极限"}},
        {{"id", 2}, {"type", "choice"}, {"ans", 0}, {"topic", "limit"}, {"diff", 2}, {"course", "s1"}, {"q", "e 极限"}, {"kp", "重要极限"}},
        {{"id", 3}, {"type", "fill"}, {"ans", json::array({"1/2", "0.5"})}, {"topic", "integral"}, {"diff", 2}, {"course", "both"}, {"q", "积分"}, {"kp", "定积分"}}
    });
    assert(call(h, "setContent", {{"questions", qs}})["count"] == 3);

    assert(call(h, "filterQuestions", {{"topic", "limit"}})["total"] == 2);
    assert(call(h, "filterQuestions", {{"course", "s1"}})["total"] == 3);
    assert(call(h, "filterQuestions", {{"course", "s1"}, {"topic", "limit"}})["total"] == 2);
    assert(call(h, "filterQuestions", {{"query", "积分"}})["total"] == 1);

    // Bank vs wrong review semantics
    auto r1 = call(h, "recordAnswer", {{"id", "1"}, {"ok", false}, {"nowMs", 1735000000000LL}});
    assert(r1["inWrong"] == true && r1["wrongCount"] == 1);
    auto r2 = call(h, "recordAnswer", {{"id", "1"}, {"ok", true}, {"mode", "wrong"}, {"nowMs", 1735000060000LL}});
    assert(r2["wrongHit"] == 1 && r2["inWrong"] == true);
    auto r3 = call(h, "recordAnswer", {{"id", "1"}, {"ok", true}, {"mode", "wrong"}, {"nowMs", 1735000120000LL}});
    assert(r3["removedFromWrong"] == true && r3["inWrong"] == false);
    call(h, "recordAnswer", {{"id", "2"}, {"ok", false}, {"nowMs", 1735000180000LL}});
    auto r4 = call(h, "recordAnswer", {{"id", "2"}, {"ok", true}, {"mode", "bank"}, {"nowMs", 1735000240000LL}});
    assert(r4["inWrong"] == false && r4["wrongCount"] == 0);

    // Fav / note / reason / mastered / studyDone
    assert(call(h, "toggleFav", {{"id", "3"}})["fav"] == true);
    assert(call(h, "toggleFav", {{"id", "3"}})["fav"] == false);
    call(h, "setNote", {{"id", "1"}, {"text", "等价无穷小在加减项要慎用 🎯"}});
    assert(call(h, "getState")["notes"]["1"].get<std::string>().find("🎯") != std::string::npos);
    call(h, "setReason", {{"id", "1"}, {"reason", "concept"}});
    assert(callErr(h, json({{"method","setReason"},{"params",{{"id","1"},{"reason","bad-code"}}}}).dump())["error"]["code"] == "INVALID_REASON");
    assert(call(h, "toggleMastered", {{"ci", 0}, {"ii", 3}})["mastered"] == true);
    assert(call(h, "toggleStudyDone", {{"id", "c1s4b"}})["done"] == true);
    assert(call(h, "toggleStudyDone", {{"id", "c1s4b"}})["done"] == false);

    // Flashcard SRS
    auto c1 = call(h, "gradeCard", {{"id", "g-0"}, {"grade", 3}, {"nowMs", 1735000000000LL}});
    assert(c1["lvl"] == 1 && c1["requeue"] == false);
    auto c2 = call(h, "gradeCard", {{"id", "g-0"}, {"grade", 1}, {"nowMs", 1735000100000LL}});
    assert(c2["lvl"] == 1 && c2["requeue"] == true);
    auto c3 = call(h, "gradeCard", {{"id", "g-0"}, {"grade", 0}, {"nowMs", 1735000200000LL}});
    assert(c3["lvl"] == 0 && c3["levelName"] == "新卡");
    assert(callErr(h, json({{"method","gradeCard"},{"params",{{"id","g-0"},{"grade",2}}}}).dump())["error"]["code"] == "INVALID_GRADE");

    // Mock exam: objective computed by C++, self-judge respected, hist capped 30, records not polluted
    json mockItems = json::array({
        {{"q", "选择题"}, {"answer", 2}},
        {{"q", "字母答案选择题"}, {"answer", "B"}}
    });
    json mockAns = {{"0", {{"sel", 2}}}, {"1", {{"sel", 1}}}}; // B 应为 index 1，选 1 应判对
    auto mr = call(h, "finishMock", {{"items", mockItems}, {"answers", mockAns}, {"startTs", 1735000000000LL}, {"nowMs", 1735000123000LL}, {"name", "测试卷"}});
    assert(mr["score"] == 100 && mr["correct"] == 2 && mr["secs"] == 123);
    assert(call(h, "getState")["mockhist"].size() == 1);
    assert(call(h, "getState")["mocksave"].is_null());
    // 整卷复盘 mocklast 持久化、纸面作答待自评与自评回写、错题一键入本不污染 records
    assert(call(h, "getState")["mocklast"]["score"] == 100);
    assert(call(h, "getState")["mocklast"]["snapshot"].is_object());
    json items2 = json::array({
        {{"id", "1"}, {"q", "选择题1"}, {"answer", 1}},
        {{"id", "2"}, {"q", "主观题"}, {"ans", "x^2"}}
    });
    json ans2 = {{"0", {{"sel", 0}}}, {"1", {{"paperDone", true}}}}; // 第1题选错、第2题纸面作答待自评
    json qsSnap = json::array({ json{{"qAst", json::array({json{{"t","text"},{"v","题1"}}})}}, json{{"qAst", json::array({json{{"t","text"},{"v","题2"}}})}} });
    json snapObj = {{"name", "闭卷复盘卷"}, {"qs", qsSnap}, {"ans", ans2}};
    auto mr2 = call(h, "finishMock", {{"items", items2}, {"answers", ans2}, {"startTs", 1735000000000LL}, {"nowMs", 1735000200000LL}, {"name", "闭卷复盘卷"}, {"snapshot", snapObj}});
    assert(mr2["score"] == 0 && mr2["correct"] == 0);
    assert(mr2["perQuestion"][0]["ok"] == false && mr2["perQuestion"][0].value("selfPending", false) == false);
    assert(mr2["perQuestion"][1]["selfPending"] == true);
    int wrongBeforeAdd = call(h, "getState")["wrong"].size();
    size_t recordsBeforeAdd = call(h, "getState")["records"].size();
    auto addRes = call(h, "addMockWrong", {{"ids", json::array({"1", "999999-nonexistent", "1"})}});
    assert(addRes["added"] == 1 && call(h, "getState")["records"].size() == recordsBeforeAdd);
    auto stAfterAdd = call(h, "getState");
    bool foundWrong1 = false; for (const auto& w : stAfterAdd["wrong"]) if (w.get<std::string>() == "1") foundWrong1 = true;
    assert(foundWrong1);
    (void)wrongBeforeAdd;
    auto sg = call(h, "selfGradeMock", {{"index", 1}, {"ok", true}});
    assert(sg["correct"] == 1 && sg["score"] == 50 && sg["perQuestion"][1]["selfPending"] == false);
    assert(call(h, "getState")["mockhist"].back()["score"] == 50);
    // 快照导出再导入后 mocklast 仍在
    auto exported = call(h, "exportBackup");
    call(h, "importBackup", {{"data", exported}, {"mode", "replace"}});
    assert(call(h, "getState")["mocklast"]["score"] == 50);

    // Settings validation
    assert(call(h, "setSetting", {{"key", "theme"}, {"value", "dark"}})["settings"]["theme"] == "dark");
    assert(callErr(h, json({{"method","setSetting"},{"params",{{"key","theme"},{"value","neon"}}}}).dump())["error"]["code"] == "INVALID_THEME");
    assert(callErr(h, json({{"method","setSetting"},{"params",{{"key","examDate"},{"value","2027/12/25"}}}}).dump())["error"]["code"] == "INVALID_DATE");

    // Legacy migration with localStorage raw strings
    json legacy = {
        {"v2_mastered", R"(["0-0","0-1","2-3"])"},
        {"v2_records", R"({"7":{"ok":true,"time":1700000000000},"8":{"ok":false,"time":1700000001000}})"},
        {"v2_wrong", R"(["8"])"},
        {"v2_fav", R"(["7"])"},
        {"v2_notes", R"({"8":"易错：先检查定义域"})"},
        {"v2_fc", R"({"1.5-0":{"lvl":3,"ts":1700000000000}})"},
        {"v2_theme", R"("dark")"},
        {"v2_pure", "true"},
        {"v2_formulaOn", "false"},
        {"v2_examdate", R"("2027-12-25")"}
    };
    auto mg = call(h, "migrateLegacy", {{"legacy", legacy}, {"replace", true}});
    assert(mg["migratedCount"] == 10);
    assert(mg["state"]["mastered"].size() == 3);
    assert(mg["state"]["records"]["7"]["ok"] == true);
    assert(mg["state"]["wrong"][0] == "8");
    assert(mg["state"]["settings"]["theme"] == "dark");
    assert(mg["state"]["settings"]["pure"] == true);
    assert(mg["state"]["settings"]["formulaOn"] == false);

    // Backup export -> import merge round trip
    auto exp = call(h, "exportBackup");
    assert(exp["format"] == "math-workbench-backup");
    uint64_t h2 = mc_create();
    assert(h2 != h);
    auto imported = call(h2, "importBackup", {{"data", exp}, {"mode", "replace"}});
    assert(imported["state"]["records"]["7"]["ok"] == true);
    // Isolation: h2 changes do not touch h
    call(h2, "clearWrong", {{"confirm", true}});
    assert(call(h, "getState")["wrong"].size() == 1);
    assert(callErr(h2, "not a json")["error"]["code"] == "INVALID_JSON");
    assert(callErr(h2, R"({"method":"noSuchMethod"})")["error"]["code"] == "METHOD_NOT_FOUND");
    assert(callErr(h2, R"({"params":{}})")["error"]["code"] == "INVALID_REQUEST");

    // submitAnswer atomic grading via C++ (choice and fraction equivalence)
    auto sa1 = call(h2, "setContent", {{"questions", qs}});
    auto saBad = callErr(h2, json({{"method","submitAnswer"},{"params",{{"id","99"},{"choice",0}}}}).dump());
    assert(saBad["ok"] == false);
    assert(call(h2, "submitAnswer", {{"id", 1}, {"choice", 1}})["ok"] == true);
    auto fa = call(h2, "submitAnswer", {{"id", "3"}, {"text", "0.5"}});
    assert(fa["ok"] == true);
    auto fa2 = call(h2, "submitAnswer", {{"id", "3"}, {"text", "2/4"}});
    assert(fa2["ok"] == true);
    auto judge = call(h2, "judgeMockAnswer", {{"item", {{"answer", "D"}}}, {"answerGiven", {{"sel", 3}}}});
    assert(judge["ok"] == true);
    auto fq = call(h2, "buildFlashQueue", {{"ids", json::array({"a","b"})}});
    assert(fq["queue"].size() == 2);
    call(h2, "clearRecords", {{"confirm", true}});
    assert(call(h2, "getState")["records"].size() == 0);

    // Destroy semantics: double destroy and invalid handle never crash
    assert(mc_destroy(h2) == 1);
    assert(mc_destroy(h2) == 0);
    auto dead = callErr(h2, R"({"method":"getState"})");
    assert(dead["ok"] == false && dead["error"]["code"] == "INVALID_HANDLE");
    assert(mc_destroy(h) == 1);
    assert(mc_destroy(h) == 0);

    std::cout << "ALL C++ CORE TESTS PASSED\n";
    return 0;
}
