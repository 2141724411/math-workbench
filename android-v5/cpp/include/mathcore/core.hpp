#pragma once
#include <cstdint>
#include <cstdio>
#include <map>
#include <mutex>
#include <string>
#include <vector>
#include "nlohmann/json.hpp"

namespace mathcore {

using json = nlohmann::json;
inline constexpr uint32_t kAbiVersion = 40000;
inline constexpr int kSchemaVersion = 4;

class DomainError : public std::exception {
public:
    explicit DomainError(std::string code, std::string message)
        : code_(std::move(code)), message_(std::move(message)) {
        what_ = code_ + ": " + message_;
    }
    const char* what() const noexcept override { return what_.c_str(); }
    const std::string& code() const noexcept { return code_; }
private:
    std::string code_, message_, what_;
};

struct Record { bool ok = false; int64_t time = 0; };
struct FcCard { int lvl = 0; int64_t ts = 0; };

struct State {
    std::map<std::string, bool> mastered;
    std::map<std::string, Record> records;
    std::vector<std::string> wrong, fav, studyDone, checkins;
    std::map<std::string, int> wronghits;
    json mockhist = json::array();
    json mocksave = nullptr;
    json mocklast = nullptr;
    std::map<std::string, FcCard> fc;
    std::map<std::string, std::string> notes;
    std::map<std::string, json> reasons;
    json settings = json::object();

    State();
    json toJson(int64_t revision) const;
    static State fromJson(const json& j);
};

class Engine {
public:
    Engine() = default;
    json dispatchJson(const std::string& requestJson);
    json call(const std::string& method, const json& params);
    const State& state() const { return state_; }
    void setClockForTests(int64_t fixedMs) { fixedClockMs_ = fixedMs; }

private:
    State state_;
    json questions_ = json::array();
    std::map<std::string, size_t> qById_;
    json dedupAlias_ = json::object();
    bool remapQuestionIdsImpl();
    int64_t revision_ = 0;
    int64_t fixedClockMs_ = 0;

    int64_t nowMs(const json& params = json::object()) const;
    std::string todayStr(int64_t nowMs) const;
    void checkin(int64_t nowMs);
    void bump() { ++revision_; }
    void applySetting(const std::string& key, const json& value);
    json snapshot() const { return state_.toJson(revision_); }
    json migrateLegacy(const json& params);
    json filterQuestions(const json& p);
    json stats(int64_t nowMs) const;
    json finishMock(const json& p);
    json recordAnswerImpl(const std::string& id, bool ok, const std::string& mode, int64_t now);
};

// C ABI 句柄表（薄边界，供 WASM / 原生测试 / 跨语言共享）
extern "C" {
int32_t mc_abi_version(void);
uint64_t mc_create(void);
int32_t mc_destroy(uint64_t handle);
const char* mc_dispatch(uint64_t handle, const char* request_json);
}

} // namespace mathcore
