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
        {{"id", 3}, {"type", "fill"}, {"ans", json::array({"1/2", "0.5"})}, {"subject", "probability"}, {"topic", "integral"}, {"diff", 2}, {"course", "both"}, {"q", "积分"}, {"kp", "定积分"}}
    });
    assert(call(h, "setContent", {{"questions", qs}})["count"] == 3);

    assert(call(h, "filterQuestions", {{"topic", "limit"}})["total"] == 2);
    assert(call(h, "filterQuestions", {{"course", "s1"}})["total"] == 3);
    assert(call(h, "filterQuestions", {{"course", "s1"}, {"topic", "limit"}})["total"] == 2);
    assert(call(h, "filterQuestions", {{"query", "积分"}})["total"] == 1);
    assert(call(h, "filterQuestions", {{"subject", "probability"}})["total"] == 1);
    assert(call(h, "filterQuestions", {{"subject", "calculus"}})["total"] == 2);
    assert(call(h, "filterQuestions", {{"subject", "all"}})["total"] == 3);
    // V5.1 已做/未做状态过滤（此时尚无作答记录，全部为未做）
    assert(call(h, "filterQuestions", {{"status", "untried"}})["total"] == 3);
    assert(call(h, "filterQuestions", {{"status", "done"}})["total"] == 0);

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

    // V5.1 状态过滤：做完 1 题（曾错后对）与 2 题（后对）后，未做只剩 3
    assert(call(h, "filterQuestions", {{"status", "done"}})["total"] == 2);
    assert(call(h, "filterQuestions", {{"status", "untried"}})["total"] == 1);
    assert(call(h, "filterQuestions", {{"status", "correct"}})["total"] == 2);
    assert(call(h, "filterQuestions", {{"status", "all"}})["total"] == 3);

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
    assert(call(h, "getState")["records"]["1"]["ok"] == false); // 真题/模考与题库使用同一 id，作答记录同步
    int wrongBeforeAdd = call(h, "getState")["wrong"].size();
    size_t recordsBeforeAdd = call(h, "getState")["records"].size();
    auto addRes = call(h, "addMockWrong", {{"ids", json::array({"1", "3", "999999-nonexistent", "1"})}}); // #1 已在交卷时同步，#3 为新增，#1 重复与无效 ID 忽略
    assert(addRes["added"] == 1 && call(h, "getState")["records"].size() == recordsBeforeAdd);
    auto stAfterAdd = call(h, "getState");
    bool foundWrong1 = false; for (const auto& w : stAfterAdd["wrong"]) if (w.get<std::string>() == "1") foundWrong1 = true;
    assert(foundWrong1);
    (void)wrongBeforeAdd;
    auto sg = call(h, "selfGradeMock", {{"index", 1}, {"ok", true}});
    assert(sg["correct"] == 1 && sg["score"] == 50 && sg["perQuestion"][1]["selfPending"] == false);
    assert(call(h, "getState")["records"]["2"]["ok"] == true); // 主观题自评后同步题库同 ID 记录
    assert(call(h, "getState")["mockhist"].back()["score"] == 50);
    // 快照导出再导入后 mocklast 仍在
    auto exported = call(h, "exportBackup");
    call(h, "importBackup", {{"data", exported}, {"mode", "replace"}});
    assert(call(h, "getState")["mocklast"]["score"] == 50);

    // Settings validation
    assert(call(h, "setSetting", {{"key", "theme"}, {"value", "dark"}})["settings"]["theme"] == "dark");
    assert(callErr(h, json({{"method","setSetting"},{"params",{{"key","theme"},{"value","neon"}}}}).dump())["error"]["code"] == "INVALID_THEME");
    assert(call(h, "setSetting", {{"key", "palette"}, {"value", "ink"}})["settings"]["palette"] == "ink");
    assert(callErr(h, json({{"method","setSetting"},{"params",{{"key","palette"},{"value","neon"}}}}).dump())["error"]["code"] == "INVALID_PALETTE");
    assert(call(h, "setSetting", {{"key", "palette"}, {"value", "sky"}})["settings"]["palette"] == "sky");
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

    // 题库查重 dedupAlias：C++ 层合并 records/wrong/fav/notes/wronghits/mocksave 并防悬挂
    {
        uint64_t hd = mc_create();
        assert(hd > 0);
        json qsDedup = json::array({
            {{"id", "K1"}, {"type", "choice"}, {"ans", 0}, {"topic", "ode"}, {"diff", 1}, {"course", "both"}, {"q", "keep1"}, {"kp", "k"}},
            {{"id", "K2"}, {"type", "fill"}, {"ansText", "1"}, {"topic", "limit"}, {"diff", 1}, {"course", "both"}, {"q", "keep2"}, {"kp", "k"}},
            {{"id", "OLD-orphan"}, {"type", "fill"}, {"ansText", "2"}, {"topic", "limit"}, {"diff", 1}, {"course", "both"}, {"q", "o"}, {"kp", "k"}}
        });
        json alias = {{"DUP-A", "K1"}, {"DUP-B", "K1"}, {"DUP-C", "K2"}};
        call(hd, "setContent", {{"questions", qsDedup}, {"dedupAlias", alias}});

        // 1) 在 setContent 之后 importBackup(replace)：自动 remap
        json stImp = {
            {"schemaVersion", 4},
            {"records", {{"DUP-A", {{"ok", true}, {"time", 300}}}, {"K1", {{"ok", false}, {"time", 100}}}, {"K2", {{"ok", false}, {"time", 500}}}}},
            {"wrong", json::array({"DUP-A", "K1", "DUP-C"})},
            {"fav", json::array({"DUP-A", "DUP-B"})},
            {"wronghits", {{"DUP-A", 1}, {"K1", 3}}},
            {"notes", {{"DUP-A", "old note"}, {"K1", "keep note"}}},
            {"mocksave", {{"name", "test"}, {"qs", json::array({{{"id", "DUP-A"}}, {{"id", "K1"}}})}, {"idx", 0}, {"ans", json::object()}, {"startTs", 1}}}
        };
        call(hd, "importBackup", {{"data", {{"state", stImp}}}, {"mode", "replace"}});
        auto st1 = call(hd, "getState");
        assert(st1["records"].contains("DUP-A") == false && st1["records"].contains("DUP-B") == false && st1["records"].contains("DUP-C") == false);
        assert(st1["records"]["K1"]["time"] == 300 && st1["records"]["K1"]["ok"] == true); // 更新的记录胜出
        assert(st1["records"]["K2"]["time"] == 500); // 不相关记录不动
        assert(st1["wrong"].size() == 2); // 映射后去重只剩 K1, K2
        assert(st1["fav"].size() == 1 && st1["fav"][0] == "K1");
        assert(st1["wronghits"].contains("DUP-A") == false && st1["wronghits"]["K1"] == 3);
        assert(st1["notes"]["K1"].get<std::string>().find("keep note") != std::string::npos && st1["notes"]["K1"].get<std::string>().find("old note") != std::string::npos);
        assert(st1["mocksave"]["qs"].size() == 2); // 不删题，保持题号下标
        assert(st1["mocksave"]["qs"][0]["id"] == "K1" && st1["mocksave"]["qs"][1]["id"] == "K1");

        // 幂等：再次 remap 无变更
        auto rm2 = call(hd, "remapQuestionIds", {{"alias", alias}});
        assert(rm2["changed"] == false);

        // 2) merge 模式导入：老记录不覆盖更新的新记录
        json stOld = stImp; stOld["records"]["DUP-A"]["time"] = 50;
        call(hd, "importBackup", {{"data", {{"state", stOld}}}, {"mode", "merge"}});
        auto st2 = call(hd, "getState");
        assert(st2["records"].contains("DUP-A") == false && st2["records"]["K1"]["time"] == 300);

        // 3) migrateLegacy 自动映射 v2_records / v2_wrong 中的重复题 id
        json legIn = {{"v2_records", R"({"DUP-C":{"ok":true,"time":800}})"}, {"v2_wrong", R"(["DUP-C"])"}};
        json mParams = {{"legacy", legIn}, {"replace", false}};
        call(hd, "migrateLegacy", mParams);
        auto st3 = call(hd, "getState");
        assert(st3["records"]["K2"]["time"] == 800 && st3["records"].contains("DUP-C") == false);
        assert(st3["wrong"].size() == 1 && st3["wrong"][0] == "K2"); // v2_wrong 全量覆盖后 DUP-C 映射为 K2

        // 4) 快照导出再导入仍保持干净；被删 id 判题报 INVALID_ID
        auto expD = call(hd, "exportBackup");
        call(hd, "importBackup", {{"data", expD}, {"mode", "replace"}});
        assert(call(hd, "getState")["records"].contains("DUP-C") == false);
        auto badOld = callErr(hd, json({{"method","submitAnswer"},{"params",{{"id","DUP-A"},{"choice",0}}}}).dump());
        assert(badOld["ok"] == false && badOld["error"]["code"] == "INVALID_ID");
        assert(call(hd, "submitAnswer", {{"id","K1"},{"choice",0}})["ok"] == true);

        // 5) 先 import 后 setContent（老用户先恢复状态后装题库的顺序）
        uint64_t he = mc_create();
        assert(he > 0);
        call(he, "importBackup", {{"data", {{"state", stImp}}}, {"mode", "replace"}});
        call(he, "setContent", {{"questions", qsDedup}, {"dedupAlias", alias}});
        assert(call(he, "getState")["records"].contains("DUP-A") == false);
        assert(mc_destroy(he) == 1);
        assert(mc_destroy(hd) == 1);
    }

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
