#include "mathcore/core.hpp"
#include <atomic>
#include <memory>
#include <unordered_map>

namespace mathcore {
namespace {

struct Session {
    std::mutex mu;
    Engine engine;
    std::string lastResponse;
};

std::mutex g_tableMu;
std::unordered_map<uint64_t, std::shared_ptr<Session>> g_sessions;
std::atomic<uint64_t> g_nextHandle{1};

thread_local std::string t_errorResponse;

} // namespace

extern "C" {

int32_t mc_abi_version(void) { return static_cast<int32_t>(kAbiVersion); }

uint64_t mc_create(void) {
    std::lock_guard<std::mutex> lock(g_tableMu);
    uint64_t h = g_nextHandle.fetch_add(1);
    if (h == 0) h = g_nextHandle.fetch_add(1);
    g_sessions[h] = std::make_shared<Session>();
    return h;
}

int32_t mc_destroy(uint64_t handle) {
    std::lock_guard<std::mutex> lock(g_tableMu);
    auto it = g_sessions.find(handle);
    if (it == g_sessions.end()) return 0;
    g_sessions.erase(it);
    return 1;
}

const char* mc_dispatch(uint64_t handle, const char* request_json) {
    std::shared_ptr<Session> sess;
    {
        std::lock_guard<std::mutex> lock(g_tableMu);
        auto it = g_sessions.find(handle);
        if (it != g_sessions.end()) sess = it->second;
    }
    if (!sess) {
        t_errorResponse = R"({"ok":false,"error":{"code":"INVALID_HANDLE","message":"句柄不存在或已销毁"}})";
        return t_errorResponse.c_str();
    }
    std::lock_guard<std::mutex> lock(sess->mu);
    std::string req = request_json ? std::string(request_json) : std::string{};
    sess->lastResponse = sess->engine.dispatchJson(req).dump();
    return sess->lastResponse.c_str();
}

} // extern "C"
} // namespace mathcore

