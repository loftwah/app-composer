cmake_minimum_required(VERSION 3.22)
project(LoftDrums VERSION 0.2.0 LANGUAGES C CXX)
set(CMAKE_CXX_STANDARD 20)
add_subdirectory("${JUCE}" juce)
juce_add_plugin(LoftDrums COMPANY_NAME Loftwah BUNDLE_ID com.loftwah.drums
 PLUGIN_MANUFACTURER_CODE Lftw PLUGIN_CODE Ld16 FORMATS AU VST3
 IS_SYNTH TRUE NEEDS_MIDI_INPUT TRUE PRODUCT_NAME "Loft Drums")
execute_process(COMMAND node bank.mjs "${CMAKE_CURRENT_BINARY_DIR}/bank.raw" WORKING_DIRECTORY "${CMAKE_CURRENT_SOURCE_DIR}" COMMAND_ERROR_IS_FATAL ANY)
execute_process(COMMAND python3 dusty.py "${PHASEFORGE}" "${CMAKE_CURRENT_BINARY_DIR}/bank.raw" WORKING_DIRECTORY "${CMAKE_CURRENT_SOURCE_DIR}" COMMAND_ERROR_IS_FATAL ANY)
set_property(DIRECTORY APPEND PROPERTY CMAKE_CONFIGURE_DEPENDS bank.mjs dusty.py credits.tsv ../../public/sp16/library.js)
juce_add_binary_data(Voices SOURCES "${CMAKE_CURRENT_BINARY_DIR}/bank.raw")
target_sources(LoftDrums PRIVATE Engine.cpp)
target_compile_definitions(LoftDrums PUBLIC JUCE_WEB_BROWSER=0 JUCE_USE_CURL=0 JUCE_VST3_CAN_REPLACE_VST2=0)
target_link_libraries(LoftDrums PRIVATE Voices juce::juce_audio_utils)
