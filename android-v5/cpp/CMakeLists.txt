cmake_minimum_required(VERSION 3.22)
project(mathcore LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)

get_filename_component(REPO_ROOT "${CMAKE_CURRENT_SOURCE_DIR}/.." ABSOLUTE)

if(ANDROID)
    add_library(mathcore SHARED src/core.cpp src/c_api.cpp src/jni.cpp)
    target_include_directories(mathcore PRIVATE include ${REPO_ROOT}/third_party)
    target_compile_options(mathcore PRIVATE -Wall -Wextra -O2 -fvisibility=hidden)
    target_link_options(mathcore PRIVATE "-Wl,-z,max-page-size=16384" "-Wl,-z,common-page-size=16384")
    find_library(log-lib log)
    target_link_libraries(mathcore PRIVATE ${log-lib})
elseif(EMSCRIPTEN)
    add_executable(mathcore_wasm src/core.cpp src/c_api.cpp)
    set_target_properties(mathcore_wasm PROPERTIES OUTPUT_NAME "mathcore")
    target_include_directories(mathcore_wasm PRIVATE include ${REPO_ROOT}/third_party)
    target_compile_options(mathcore_wasm PRIVATE -O2 -Wall -fexceptions)
    target_link_options(mathcore_wasm PRIVATE
        -O2
        -fexceptions
        -sDISABLE_EXCEPTION_CATCHING=0
        -sMODULARIZE=1
        -sEXPORT_ES6=1
        -sSINGLE_FILE=1
        -sALLOW_MEMORY_GROWTH=1
        -sENVIRONMENT=web,worker
        -sFILESYSTEM=0
        -sASSERTIONS=0
        "-sEXPORTED_FUNCTIONS=_mc_abi_version,_mc_create,_mc_destroy,_mc_dispatch,_malloc,_free"
        "-sEXPORTED_RUNTIME_METHODS=stringToUTF8,UTF8ToString,lengthBytesUTF8"
    )
else()
    option(MATHCORE_BUILD_TESTS "Build native unit tests" ON)
    option(MATHCORE_ENABLE_ASAN "Enable AddressSanitizer & UBSan" OFF)
    add_library(mathcore_static STATIC src/core.cpp src/c_api.cpp)
    target_include_directories(mathcore_static PUBLIC include ${REPO_ROOT}/third_party)
    target_compile_options(mathcore_static PRIVATE -Wall -Wextra -Wpedantic -O2)
    if(MATHCORE_BUILD_TESTS)
        enable_testing()
        add_executable(test_core tests/test_core.cpp)
        target_link_libraries(test_core PRIVATE mathcore_static)
        if(MATHCORE_ENABLE_ASAN)
            target_compile_options(mathcore_static PRIVATE -fsanitize=address,undefined -fno-omit-frame-pointer -g)
            target_compile_options(test_core PRIVATE -fsanitize=address,undefined -fno-omit-frame-pointer -g)
            target_link_options(test_core PRIVATE -fsanitize=address,undefined)
        endif()
        add_test(NAME core_unit COMMAND test_core)
    endif()
endif()
