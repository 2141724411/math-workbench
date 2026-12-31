package com.vincent.mathworkbench.core

/**
 * 与浏览器 WASM 共用同一份 cpp/src/core.cpp 领域内核。
 * 句柄在进程内单例持有，Activity 重建时不重复泄漏 C++ Session。
 */
internal object NativeCore {
    private const val EXPECTED_ABI = 40000
    @Volatile private var handle: Long = 0L

    init {
        System.loadLibrary("mathcore")
    }

    @Synchronized
    fun getHandle(): Long {
        if (handle == 0L) {
            val abi = nativeAbiVersion()
            check(abi == EXPECTED_ABI) { "C++ 内核 ABI 不匹配: $abi != $EXPECTED_ABI" }
            val h = nativeCreate()
            check(h != 0L) { "mc_create 返回空句柄" }
            handle = h
        }
        return handle
    }

    fun dispatch(requestJson: String): String = nativeDispatch(getHandle(), requestJson)

    @JvmStatic private external fun nativeAbiVersion(): Int
    @JvmStatic private external fun nativeCreate(): Long
    @JvmStatic private external fun nativeDestroy(handle: Long): Int
    @JvmStatic private external fun nativeDispatch(handle: Long, requestJson: String): String
}
