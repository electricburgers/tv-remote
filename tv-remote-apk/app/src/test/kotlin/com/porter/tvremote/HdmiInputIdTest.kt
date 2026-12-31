package com.porter.tvremote

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class HdmiInputIdTest {
    private val dump = """
          2: TvInputHardwareInfo {id=2, type=9, audio_type=0, hdmi_port=1, cable_connection_status=2}, []
          4: TvInputHardwareInfo {id=4, type=9, audio_type=0, hdmi_port=3, cable_connection_status=2}, []
        mHardwareInputIdMap: deviceId -> inputId
          2: com.example/.HdmiService/HW2
          4: com.example/.HdmiService/HW4
        mHdmiInputIdMap: id -> inputId
          2: com.example/.HdmiService/HDMI300004
    """.trimIndent()

    @Test fun mapsPortToHardwareInput() {
        assertEquals("com.example/.HdmiService/HW2", hdmiInputId(dump, 1))
        assertEquals("com.example/.HdmiService/HW4", hdmiInputId(dump, 3))
    }

    @Test fun unknownPortOrEmptyDumpGivesNull() {
        assertNull(hdmiInputId(dump, 2))
        assertNull(hdmiInputId("", 1))
    }
}
