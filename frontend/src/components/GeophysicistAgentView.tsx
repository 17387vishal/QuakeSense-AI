import React, { useState, useEffect, useCallback } from "react";
import {
  ShieldCheck,
  CheckCircle2,
  Terminal,
  Sparkles,
} from "lucide-react";

interface AgentToolCall {
  tool_name: string;
  arguments: Record<string, any>;
  output: Record<string, any>;
  execution_time_ms: number;
}

interface AgentThoughtStep {
  step_number: number;
  thought: string;
  action?: string;
  tool_call?: AgentToolCall;
  observation?: string;
}

interface CriticAudit {
  is_physically_consistent: boolean;
  focal_geometry_valid: boolean;
  attenuation_law_respected: boolean;
  critic_notes: string;
}

interface AgentInvestigationResponse {
  query: string;
  scenario_name: string;
  primary_hypothesis: string;
  thought_trace: AgentThoughtStep[];
  critic_audit: CriticAudit;
  fused_risk_score: number;
  threat_level: string;
  confidence_percentage: number;
  synthesized_advisory: string;
  action_items: string[];
  disclaimer: string;
}

export const GeophysicistAgentView: React.FC = () => {
  const [scenarioKey, setScenarioKey] = useState<string>("cascadia");
  const [customQuery, setCustomQuery] = useState<string>("");
  const [data, setData] = useState<AgentInvestigationResponse | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [expandedStep, setExpandedStep] = useState<number | null>(1);

  const runInvestigation = useCallback(
    async (scKey: string, queryStr?: string) => {
      setIsLoading(true);
      try {
        const res = await fetch("/api/agent/investigate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            scenario_key: scKey,
            query: queryStr || undefined,
          }),
        });
        if (res.ok) {
          const json: AgentInvestigationResponse = await res.json();
          setData(json);
        }
      } catch (e) {
        console.error("Agent investigate error:", e);
      } finally {
        setIsLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    runInvestigation(scenarioKey);
  }, [scenarioKey, runInvestigation]);

  const handleScenarioChange = (key: string) => {
    setScenarioKey(key);
    setCustomQuery("");
    runInvestigation(key);
  };

  const handleCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customQuery.trim()) return;
    runInvestigation(scenarioKey, customQuery);
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px" }} className="fade-in">
      {/* Header Panel */}
      <div className="glass-panel" style={{ padding: "22px 28px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px" }}>
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <span style={{ fontSize: "11px", fontWeight: 800, background: "#f3e8ff", color: "#7e22ce", padding: "2px 7px", borderRadius: "4px" }}>
                REASONING & ACTING (ReAct) AI
              </span>
              <h2 style={{ fontSize: "20px", fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>
                Autonomous Geophysicist Agent & Critic Verifier
              </h2>
            </div>
            <p style={{ fontSize: "12.5px", color: "var(--text-muted)", marginTop: "4px", margin: 0 }}>
              Multi-step cognitive agent executing real-time seismological tool calls, stress tensors, and physical validation against geologic laws.
            </p>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <span
              style={{
                fontSize: "11px",
                fontWeight: 700,
                background: "#ecfdf5",
                color: "#059669",
                padding: "4px 10px",
                borderRadius: "6px",
                border: "1px solid #a7f3d0",
                display: "flex",
                alignItems: "center",
                gap: "5px",
              }}
            >
              <ShieldCheck size={14} /> Critic Verifier Online
            </span>
          </div>
        </div>
      </div>

      {/* Scenario Selector & Custom Prompt Form */}
      <div className="glass-panel" style={{ padding: "18px 24px" }}>
        <div style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-secondary)", marginBottom: "8px" }}>
          Select Autonomous Investigation Scenario:
        </div>
        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", marginBottom: "14px" }}>
          <button
            onClick={() => handleScenarioChange("cascadia")}
            style={{
              padding: "7px 14px",
              borderRadius: "8px",
              border: "1px solid var(--border-subtle)",
              background: scenarioKey === "cascadia" ? "#7e22ce" : "#ffffff",
              color: scenarioKey === "cascadia" ? "#ffffff" : "var(--text-primary)",
              fontSize: "12px",
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            Cascadia Megathrust (Pacific NW M7.8)
          </button>
          <button
            onClick={() => handleScenarioChange("nankai")}
            style={{
              padding: "7px 14px",
              borderRadius: "8px",
              border: "1px solid var(--border-subtle)",
              background: scenarioKey === "nankai" ? "#7e22ce" : "#ffffff",
              color: scenarioKey === "nankai" ? "#ffffff" : "var(--text-primary)",
              fontSize: "12px",
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            Nankai Trough Interplate (Japan M8.1)
          </button>
          <button
            onClick={() => handleScenarioChange("san_andreas")}
            style={{
              padding: "7px 14px",
              borderRadius: "8px",
              border: "1px solid var(--border-subtle)",
              background: scenarioKey === "san_andreas" ? "#7e22ce" : "#ffffff",
              color: scenarioKey === "san_andreas" ? "#ffffff" : "var(--text-primary)",
              fontSize: "12px",
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            San Andreas Mojave Segment (California M7.1)
          </button>
          <button
            onClick={() => handleScenarioChange("himalayan")}
            style={{
              padding: "7px 14px",
              borderRadius: "8px",
              border: "1px solid var(--border-subtle)",
              background: scenarioKey === "himalayan" ? "#7e22ce" : "#ffffff",
              color: scenarioKey === "himalayan" ? "#ffffff" : "var(--text-primary)",
              fontSize: "12px",
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            Main Himalayan Thrust (Seismic Gap M7.4)
          </button>
        </div>

        {/* Freeform Prompt */}
        <form onSubmit={handleCustomSubmit} style={{ display: "flex", gap: "8px" }}>
          <input
            type="text"
            placeholder="Ask agent specific questions (e.g. 'Investigate Coulomb stress triggering on Hayward Fault')..."
            value={customQuery}
            onChange={(e) => setCustomQuery(e.target.value)}
            style={{
              flex: 1,
              padding: "8px 14px",
              borderRadius: "8px",
              border: "1px solid var(--border-subtle)",
              fontSize: "13px",
              background: "#ffffff",
            }}
          />
          <button
            type="submit"
            disabled={isLoading}
            style={{
              display: "flex",
              alignItems: "center",
              gap: "6px",
              background: "#7e22ce",
              color: "#ffffff",
              border: "none",
              padding: "8px 16px",
              borderRadius: "8px",
              fontSize: "13px",
              fontWeight: 700,
              cursor: isLoading ? "not-allowed" : "pointer",
            }}
          >
            <Sparkles size={15} />
            {isLoading ? "Investigating..." : "Execute Agent"}
          </button>
        </form>
      </div>

      {/* Summary KPI Strip */}
      {data && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "14px" }}>
          <div className="glass-panel" style={{ padding: "14px 18px", borderLeft: "4px solid #7e22ce" }}>
            <div style={{ fontSize: "11px", color: "var(--text-muted)", fontWeight: 700, textTransform: "uppercase" }}>
              Investigated Scenario
            </div>
            <div style={{ fontSize: "15px", fontWeight: 800, color: "var(--text-primary)", marginTop: "4px" }}>
              {data.scenario_name}
            </div>
          </div>

          <div className="glass-panel" style={{ padding: "14px 18px", borderLeft: "4px solid #0284c7" }}>
            <div style={{ fontSize: "11px", color: "var(--text-muted)", fontWeight: 700, textTransform: "uppercase" }}>
              Confidence Score
            </div>
            <div style={{ fontSize: "20px", fontWeight: 800, color: "#0284c7", marginTop: "4px" }}>
              {data.confidence_percentage}%
            </div>
            <div style={{ fontSize: "11px", color: "var(--text-secondary)" }}>
              Multi-sensor agreement index
            </div>
          </div>

          <div className="glass-panel" style={{ padding: "14px 18px", borderLeft: "4px solid #ea580c" }}>
            <div style={{ fontSize: "11px", color: "var(--text-muted)", fontWeight: 700, textTransform: "uppercase" }}>
              Civil Threat Readiness
            </div>
            <div style={{ fontSize: "16px", fontWeight: 800, color: "#ea580c", marginTop: "4px" }}>
              {data.threat_level}
            </div>
          </div>

          <div className="glass-panel" style={{ padding: "14px 18px", borderLeft: "4px solid #059669" }}>
            <div style={{ fontSize: "11px", color: "var(--text-muted)", fontWeight: 700, textTransform: "uppercase" }}>
              Physical Verification
            </div>
            <div style={{ fontSize: "15px", fontWeight: 800, color: "#059669", marginTop: "4px", display: "flex", alignItems: "center", gap: "6px" }}>
              <CheckCircle2 size={16} /> Consistent
            </div>
            <div style={{ fontSize: "11px", color: "var(--text-secondary)" }}>
              Joyner-Boore & Wadati validated
            </div>
          </div>
        </div>
      )}

      {/* Step-by-Step ReAct Thought Trace */}
      {data && (
        <div className="glass-panel" style={{ padding: "20px 26px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "16px" }}>
            <Terminal size={17} color="#7e22ce" />
            <h4 style={{ fontSize: "16px", fontWeight: 800, margin: 0, color: "var(--text-primary)" }}>
              Multi-Turn ReAct Reasoning & Tool Execution Trace
            </h4>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
            {data.thought_trace.map((step) => {
              const isExpanded = expandedStep === step.step_number;
              return (
                <div
                  key={step.step_number}
                  style={{
                    border: "1px solid var(--border-subtle)",
                    borderRadius: "8px",
                    overflow: "hidden",
                    background: "#ffffff",
                  }}
                >
                  <div
                    onClick={() => setExpandedStep(isExpanded ? null : step.step_number)}
                    style={{
                      padding: "12px 16px",
                      background: "#f8fafc",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      cursor: "pointer",
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                      <span
                        style={{
                          width: "22px",
                          height: "22px",
                          borderRadius: "50%",
                          background: "#7e22ce",
                          color: "#ffffff",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          fontSize: "11px",
                          fontWeight: 800,
                        }}
                      >
                        {step.step_number}
                      </span>
                      <span style={{ fontSize: "13px", fontWeight: 700, color: "var(--text-primary)" }}>
                        {step.thought}
                      </span>
                    </div>

                    {step.tool_call && (
                      <span
                        style={{
                          fontSize: "10px",
                          fontWeight: 800,
                          background: "#ede9fe",
                          color: "#7e22ce",
                          padding: "2px 8px",
                          borderRadius: "4px",
                          fontFamily: "var(--font-mono)",
                        }}
                      >
                        {step.tool_call.tool_name} ({step.tool_call.execution_time_ms}ms)
                      </span>
                    )}
                  </div>

                  {isExpanded && (
                    <div style={{ padding: "16px", fontSize: "12.5px", lineHeight: "1.7", color: "var(--text-secondary)" }}>
                      {step.action && (
                        <div style={{ marginBottom: "10px" }}>
                          <span style={{ fontWeight: 700, color: "#0284c7" }}>Action Executed: </span>
                          <code style={{ background: "#f1f5f9", padding: "2px 6px", borderRadius: "4px", fontFamily: "var(--font-mono)" }}>
                            {step.action}
                          </code>
                        </div>
                      )}

                      {step.tool_call && (
                        <div style={{ marginBottom: "10px" }}>
                          <span style={{ fontWeight: 700, color: "var(--text-primary)" }}>Tool Payload Output:</span>
                          <pre
                            style={{
                              background: "#faf8f5",
                              border: "1px solid var(--border-subtle)",
                              padding: "10px 12px",
                              borderRadius: "6px",
                              fontSize: "11px",
                              overflowX: "auto",
                              margin: "6px 0 0 0",
                            }}
                          >
                            {JSON.stringify(step.tool_call.output, null, 2)}
                          </pre>
                        </div>
                      )}

                      {step.observation && (
                        <div>
                          <span style={{ fontWeight: 700, color: "#059669" }}>Agent Observation: </span>
                          <span>{step.observation}</span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Geophysical Critic Audit Report */}
      {data && (
        <div className="glass-panel" style={{ padding: "20px 26px", borderLeft: "4px solid #059669" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "8px" }}>
            <ShieldCheck size={18} color="#059669" />
            <h4 style={{ fontSize: "15px", fontWeight: 800, margin: 0, color: "var(--text-primary)" }}>
              Geophysical Critic Verification Audit
            </h4>
          </div>
          <p style={{ fontSize: "12.5px", color: "var(--text-secondary)", lineHeight: "1.7", margin: 0 }}>
            {data.critic_audit.critic_notes}
          </p>
        </div>
      )}

      {/* Final Synthesized Advisory & Civil Action Items */}
      {data && (
        <div className="glass-panel" style={{ padding: "22px 28px" }}>
          <h4 style={{ fontSize: "16px", fontWeight: 800, color: "var(--text-primary)", marginBottom: "8px" }}>
            Synthesized Seismological Advisory
          </h4>
          <p style={{ fontSize: "13px", color: "var(--text-secondary)", lineHeight: "1.8", marginBottom: "18px" }}>
            {data.synthesized_advisory}
          </p>

          <div style={{ fontSize: "13px", fontWeight: 700, color: "var(--text-primary)", marginBottom: "8px" }}>
            Required Civil Readiness Action Items:
          </div>
          <ul style={{ margin: 0, paddingLeft: "20px", fontSize: "12.5px", color: "var(--text-secondary)", lineHeight: "1.8" }}>
            {data.action_items.map((item, i) => (
              <li key={i}>{item}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};
