#include <jni.h>
#include <cstdint>
#include <string>

extern "C" int32_t mc_abi_version(void);
extern "C" uint64_t mc_create(void);
extern "C" int32_t mc_destroy(uint64_t);
extern "C" const char* mc_dispatch(uint64_t, const char*);

namespace {

// UTF-16 jchar 序列 -> 标准 UTF-8（正确处理代理对，避免 GetStringUTFChars 的 MUTF-8 问题）
std::string jstringToUtf8(JNIEnv* env, jstring s) {
    if (!s) return {};
    jsize len = env->GetStringLength(s);
    const jchar* chars = env->GetStringChars(s, nullptr);
    if (!chars) return {};
    std::string out;
    out.reserve(static_cast<size_t>(len) * 2);
    for (jsize i = 0; i < len; ++i) {
        uint32_t cp = chars[i];
        if (cp >= 0xD800 && cp <= 0xDBFF && i + 1 < len && chars[i + 1] >= 0xDC00 && chars[i + 1] <= 0xDFFF) {
            cp = 0x10000 + ((cp - 0xD800) << 10) + (chars[i + 1] - 0xDC00);
            ++i;
        } else if (cp >= 0xD800 && cp <= 0xDFFF) {
            cp = 0xFFFD;
        }
        if (cp < 0x80) out.push_back(static_cast<char>(cp));
        else if (cp < 0x800) {
            out.push_back(static_cast<char>(0xC0 | (cp >> 6)));
            out.push_back(static_cast<char>(0x80 | (cp & 0x3F)));
        } else if (cp < 0x10000) {
            out.push_back(static_cast<char>(0xE0 | (cp >> 12)));
            out.push_back(static_cast<char>(0x80 | ((cp >> 6) & 0x3F)));
            out.push_back(static_cast<char>(0x80 | (cp & 0x3F)));
        } else {
            out.push_back(static_cast<char>(0xF0 | (cp >> 18)));
            out.push_back(static_cast<char>(0x80 | ((cp >> 12) & 0x3F)));
            out.push_back(static_cast<char>(0x80 | ((cp >> 6) & 0x3F)));
            out.push_back(static_cast<char>(0x80 | (cp & 0x3F)));
        }
    }
    env->ReleaseStringChars(s, chars);
    return out;
}

// 标准 UTF-8 -> jchar（UTF-16）序列
jstring utf8ToJstring(JNIEnv* env, const char* cstr) {
    if (!cstr) return env->NewStringUTF("");
    const unsigned char* p = reinterpret_cast<const unsigned char*>(cstr);
    std::u16string out;
    while (*p) {
        uint32_t cp = 0;
        int need = 0;
        if (*p < 0x80) { cp = *p++; need = 0; }
        else if ((*p & 0xE0) == 0xC0) { cp = *p & 0x1F; ++p; need = 1; }
        else if ((*p & 0xF0) == 0xE0) { cp = *p & 0x0F; ++p; need = 2; }
        else if ((*p & 0xF8) == 0xF0) { cp = *p & 0x07; ++p; need = 3; }
        else { ++p; cp = 0xFFFD; need = 0; }
        bool valid = true;
        for (int k = 0; k < need; ++k) {
            if ((*p & 0xC0) != 0x80) { valid = false; break; }
            cp = (cp << 6) | (*p & 0x3F);
            ++p;
        }
        if (!valid || cp > 0x10FFFF) { out.push_back(0xFFFD); continue; }
        if (cp >= 0x10000) {
            cp -= 0x10000;
            out.push_back(static_cast<char16_t>(0xD800 + (cp >> 10)));
            out.push_back(static_cast<char16_t>(0xDC00 + (cp & 0x3FF)));
        } else out.push_back(static_cast<char16_t>(cp));
    }
    return env->NewString(reinterpret_cast<const jchar*>(out.data()), static_cast<jsize>(out.size()));
}

} // namespace

extern "C" {

JNIEXPORT jint JNICALL Java_com_vincent_mathworkbench_core_NativeCore_nativeAbiVersion(JNIEnv*, jclass) {
    return static_cast<jint>(mc_abi_version());
}

JNIEXPORT jlong JNICALL Java_com_vincent_mathworkbench_core_NativeCore_nativeCreate(JNIEnv*, jclass) {
    return static_cast<jlong>(mc_create());
}

JNIEXPORT jint JNICALL Java_com_vincent_mathworkbench_core_NativeCore_nativeDestroy(JNIEnv*, jclass, jlong handle) {
    return static_cast<jint>(mc_destroy(static_cast<uint64_t>(handle)));
}

JNIEXPORT jstring JNICALL Java_com_vincent_mathworkbench_core_NativeCore_nativeDispatch(JNIEnv* env, jclass, jlong handle, jstring req) {
    std::string utf8 = jstringToUtf8(env, req);
    const char* res = mc_dispatch(static_cast<uint64_t>(handle), utf8.c_str());
    return utf8ToJstring(env, res);
}

} // extern "C"
