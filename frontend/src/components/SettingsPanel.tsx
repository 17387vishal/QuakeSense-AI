import React, { useState, useEffect } from "react";
import { X, Plus, Trash2, Save, Users, Palette, Monitor, Moon, Sun } from "lucide-react";

export interface AppSettings {
  authors: string[];
  showAuthors: boolean;
  theme: "dark" | "light" | "system";
}

const STORAGE_KEY = "quakesense_settings";

export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return { ...defaultSettings(), ...JSON.parse(raw) };
  } catch {}
  return defaultSettings();
}

export function saveSettings(s: AppSettings) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
}

function defaultSettings(): AppSettings {
  return { authors: [], showAuthors: false, theme: "dark" };
}

interface SettingsPanelProps {
  open: boolean;
  onClose: () => void;
  settings: AppSettings;
  onSave: (s: AppSettings) => void;
}

export const SettingsPanel: React.FC<SettingsPanelProps> = ({
  open,
  onClose,
  settings,
  onSave,
}) => {
  const [authors, setAuthors] = useState<string[]>(settings.authors);
  const [showAuthors, setShowAuthors] = useState(settings.showAuthors);
  const [theme, setTheme] = useState(settings.theme);
  const [newAuthor, setNewAuthor] = useState("");

  useEffect(() => {
    setAuthors(settings.authors);
    setShowAuthors(settings.showAuthors);
    setTheme(settings.theme);
  }, [settings, open]);

  if (!open) return null;

  const addAuthor = () => {
    const name = newAuthor.trim();
    if (name && !authors.includes(name)) {
      setAuthors([...authors, name]);
      setNewAuthor("");
    }
  };

  const removeAuthor = (idx: number) => {
    setAuthors(authors.filter((_, i) => i !== idx));
  };

  const handleSave = () => {
    const updated: AppSettings = { authors, showAuthors, theme };
    onSave(updated);
    onClose();
  };

  return (
    <div className="settings-overlay" onClick={onClose}>
      <div className="settings-panel" onClick={(e) => e.stopPropagation()}>
        <div className="settings-header">
          <h2>Settings</h2>
          <button className="settings-close-btn" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <div className="settings-body">
          {/* Theme */}
          <div className="settings-section">
            <div className="settings-section-title">
              <Palette size={16} /> Appearance
            </div>
            <div className="settings-theme-row">
              {(
                [
                  { key: "dark", icon: <Moon size={14} />, label: "Dark" },
                  { key: "light", icon: <Sun size={14} />, label: "Light" },
                  { key: "system", icon: <Monitor size={14} />, label: "System" },
                ] as const
              ).map((t) => (
                <button
                  key={t.key}
                  className={`settings-theme-btn ${theme === t.key ? "active" : ""}`}
                  onClick={() => setTheme(t.key)}
                >
                  {t.icon} {t.label}
                </button>
              ))}
            </div>
          </div>

          {/* Authors */}
          <div className="settings-section">
            <div className="settings-section-title">
              <Users size={16} /> Authors / Contributors
            </div>
            <p className="settings-hint">
              Add team member names. When enabled, they appear in the dashboard header.
            </p>

            <div className="settings-author-input-row">
              <input
                type="text"
                value={newAuthor}
                onChange={(e) => setNewAuthor(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") addAuthor();
                }}
                placeholder="Enter author name..."
                className="settings-input"
              />
              <button className="settings-add-btn" onClick={addAuthor} disabled={!newAuthor.trim()}>
                <Plus size={14} /> Add
              </button>
            </div>

            <div className="settings-author-list">
              {authors.length === 0 && (
                <div className="settings-empty">No authors added yet.</div>
              )}
              {authors.map((name, idx) => (
                <div key={idx} className="settings-author-chip">
                  <span className="settings-author-avatar">
                    {name.charAt(0).toUpperCase()}
                  </span>
                  <span className="settings-author-name">{name}</span>
                  <button className="settings-remove-btn" onClick={() => removeAuthor(idx)}>
                    <Trash2 size={13} />
                  </button>
                </div>
              ))}
            </div>

            <label className="settings-toggle-row">
              <input
                type="checkbox"
                checked={showAuthors}
                onChange={(e) => setShowAuthors(e.target.checked)}
              />
              <span className="settings-toggle-label">
                Show authors on dashboard
              </span>
            </label>
          </div>
        </div>

        <div className="settings-footer">
          <button className="settings-cancel-btn" onClick={onClose}>
            Cancel
          </button>
          <button className="settings-save-btn" onClick={handleSave}>
            <Save size={14} /> Save Settings
          </button>
        </div>
      </div>
    </div>
  );
};
