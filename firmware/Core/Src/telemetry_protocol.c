/**
 * @file telemetry_protocol.c
 * @brief LoopDoctor AI - Protocol Serializer and Safe Command Parser
 */

#include "telemetry_protocol.h"
#include <stdio.h>
#include <string.h>
#include <stdlib.h>

void Telemetry_Init(void) {
    /* Initialize protocol resources */
}

uint16_t Telemetry_SerializeFrame(const TelemetryFrame_t* frame, char* output_buf, uint16_t max_len) {
    if (!frame || !output_buf || max_len < 128) return 0;

    int written = snprintf(
        output_buf,
        max_len,
        "{\"protocol_version\":%u,\"sequence\":%lu,\"timestamp_ms\":%lu,"
        "\"setpoint\":%.2f,\"feedback\":%.2f,\"error\":%.2f,"
        "\"controller_output\":%.4f,\"pwm\":%.1f,\"current\":%.3f,"
        "\"sample_interval_ms\":%u,\"scenario_id\":\"%s\",\"safety_state\":\"%s\","
        "\"saturation_status\":%s}\r\n",
        (unsigned int)frame->protocol_version,
        (unsigned long)frame->sequence,
        (unsigned long)frame->timestamp_ms,
        frame->setpoint,
        frame->feedback,
        frame->error,
        frame->controller_output,
        frame->pwm,
        frame->current,
        (unsigned int)frame->sample_interval_ms,
        frame->scenario_id,
        frame->safety_state,
        frame->saturation_status ? "true" : "false"
    );

    if (written < 0 || written >= max_len) {
        return 0;
    }
    return (uint16_t)written;
}

bool Telemetry_ParseHostCommand(const char* json_str, HostCommand_t* cmd) {
    if (!json_str || !cmd) return false;

    /* Simple robust key extraction for embedded parser */
    const char* ver_pos = strstr(json_str, "\"protocol_version\":");
    const char* seq_pos = strstr(json_str, "\"sequence\":");
    const char* type_pos = strstr(json_str, "\"command_type\":\"");

    if (!ver_pos || !seq_pos || !type_pos) {
        return false;
    }

    cmd->protocol_version = (uint8_t)atoi(ver_pos + 19);
    cmd->sequence = (uint32_t)strtoul(seq_pos + 11, NULL, 10);

    /* Extract command type */
    type_pos += 16;
    int idx = 0;
    while (*type_pos != '\"' && *type_pos != '\0' && idx < 23) {
        cmd->command_type[idx++] = *type_pos++;
    }
    cmd->command_type[idx] = '\0';

    return true;
}

uint16_t Telemetry_FormatAck(uint32_t seq, CmdAckCode_t code, const char* reason, char* output_buf, uint16_t max_len) {
    if (!output_buf || max_len < 64) return 0;

    int written = snprintf(
        output_buf,
        max_len,
        "{\"type\":\"ACK\",\"sequence\":%lu,\"code\":%d,\"status\":\"%s\",\"reason\":\"%s\"}\r\n",
        (unsigned long)seq,
        (int)code,
        (code == CMD_ACK_OK) ? "ACCEPTED" : "REJECTED",
        reason ? reason : "OK"
    );

    if (written < 0 || written >= max_len) return 0;
    return (uint16_t)written;
}
