'use client';

import { formatFingerprint, splitEndpoint } from '../lib/endpoint';
import { useLandscape } from '../lib/hooks';
import { MOD_LABELS } from '../lib/keys';
import { layoutFor, type GridPreference } from '../lib/layout';
import type { ScreenProfile, Settings } from '../lib/model';
import { writeClipboard } from '../lib/clipboard';
import { Icon, LogoMark } from './Icon';

function endpointHost(profile: ScreenProfile): string {
  try {
    const { host, port } = splitEndpoint(profile.url);
    return `${host}:${port}`;
  } catch {
    return '地址无效';
  }
}

const GRID_LABELS: Record<GridPreference, string> = {
  auto: '自动',
  row: '横排',
  column: '竖排',
  grid: '宫格',
};

export function Dashboard({
  profiles,
  selected,
  settings,
  onToggle,
  onSelectAll,
  onClearSelection,
  onOpenAdd,
  onOpenImport,
  onOpenSettings,
  onRemove,
  onConnect,
  notify,
}: {
  profiles: ScreenProfile[];
  selected: string[];
  settings: Settings;
  onToggle: (id: string) => void;
  onSelectAll: () => void;
  onClearSelection: () => void;
  onOpenAdd: () => void;
  onOpenImport: () => void;
  onOpenSettings: () => void;
  onRemove: (id: string) => void;
  onConnect: () => void;
  notify: (message: string) => void;
}) {
  const landscape = useLandscape();
  const selectedProfiles = profiles.filter((profile) => selected.includes(profile.id));
  const grid = layoutFor(Math.max(1, selectedProfiles.length), settings.grid, landscape);

  const copy = async (text: string) => {
    notify((await writeClipboard(text)) ? '命令已复制。' : '复制失败。');
  };

  return (
    <div className="dashboard">
      <header className="topbar">
        <div className="brand">
          <LogoMark />
          <div>
            <strong>DLink</strong>
            <span>LOCAL VNC CONSOLE</span>
          </div>
        </div>
        <div className="topbar-actions">
          <span className="pill pill-secure">
            <Icon name="shield" size={14} /> 证书固定
          </span>
          <span className="pill pill-quiet">Mod = {MOD_LABELS[settings.modKey]}</span>
          <button type="button" className="button button-ghost button-small" onClick={onOpenSettings}>
            <Icon name="settings" size={16} /> 设置
          </button>
        </div>
      </header>

      <main className="dashboard-main">
        <section className="hero">
          <div className="hero-copy">
            <p className="eyebrow">TAURI 2 · noVNC · 端到端加密</p>
            <h1>
              把每一块屏幕，
              <br />
              收进一个<span>控制台</span>。
            </h1>
            <p className="hero-lede">
              连接本机的多个 VNC 输出。证书指纹固定、专有令牌、多屏墙、niri
              <code>Mod</code> 快捷键，以及为手机准备的完整 PC 键盘。
            </p>
            <div className="hero-actions">
              <button type="button" className="button button-primary" onClick={onOpenImport}>
                <Icon name="upload" size={17} /> 导入配对
              </button>
              <button type="button" className="button button-secondary" onClick={onOpenAdd}>
                <Icon name="plus" size={17} /> 手动添加
              </button>
            </div>
            <div className="trust-line">
              <span>
                <Icon name="lock" size={14} /> TLS 1.2+
              </span>
              <span>
                <Icon name="shield" size={14} /> SHA-256 pin
              </span>
              <span>
                <Icon name="link" size={14} /> 仅回环 VNC
              </span>
            </div>
          </div>

          <div className="hero-visual" aria-hidden="true">
            <div className="visual-grid" style={{ gridTemplateColumns: `repeat(2, 1fr)` }}>
              <div className="visual-screen is-lit">
                <span>DP-1</span>
                <i />
              </div>
              <div className="visual-screen">
                <span>HDMI-A-1</span>
                <i />
              </div>
              <div className="visual-screen">
                <span>eDP-1</span>
                <i />
              </div>
              <div className="visual-screen is-accent">
                <span>niri · Mod</span>
                <i />
              </div>
            </div>
            <div className="visual-caption">
              <span className="status-dot status-connected" /> 4 块画面 · 一条加密链路
            </div>
          </div>
        </section>

        <section className="metrics">
          <div className="metric">
            <strong>{String(profiles.length).padStart(2, '0')}</strong>
            <span>已配对画面</span>
          </div>
          <div className="metric">
            <strong>{String(selectedProfiles.length).padStart(2, '0')}</strong>
            <span>当前布局选中</span>
          </div>
          <div className="metric">
            <strong>{MOD_LABELS[settings.modKey]}</strong>
            <span>niri Mod 映射</span>
          </div>
          <div className="metric metric-text">
            <strong>{GRID_LABELS[settings.grid]}</strong>
            <span>{selectedProfiles.length > 1 ? '多屏墙' : '单画面'}布局</span>
          </div>
        </section>

        <div className="workbench">
          <section className="panel screens-panel">
            <header className="panel-head">
              <div>
                <p className="eyebrow">SCREENS</p>
                <h2>画面</h2>
              </div>
              <div className="panel-head-actions">
                <button type="button" className="text-button" onClick={onOpenImport}>
                  导入
                </button>
                <button type="button" className="icon-button" onClick={onOpenAdd} aria-label="手动添加画面">
                  <Icon name="plus" />
                </button>
              </div>
            </header>

            {profiles.length ? (
              <>
                <div className="list-tools">
                  <button type="button" className="text-button" onClick={onSelectAll}>
                    全选
                  </button>
                  <button type="button" className="text-button" onClick={onClearSelection}>
                    清空
                  </button>
                  <span>最多同时展示 9 屏</span>
                </div>
                <div className="screen-list">
                  {profiles.map((profile) => {
                    const isSelected = selected.includes(profile.id);
                    return (
                      <div key={profile.id} className={`screen-row${isSelected ? ' is-selected' : ''}`}>
                        <input
                          id={`screen-${profile.id}`}
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => onToggle(profile.id)}
                        />
                        <label htmlFor={`screen-${profile.id}`} className="screen-main">
                          <span className="screen-icon">
                            <Icon name="monitor" size={18} />
                          </span>
                          <span className="screen-text">
                            <strong>{profile.name}</strong>
                            <small>
                              {endpointHost(profile)} · {profile.gatewayName}
                            </small>
                          </span>
                          <span className="screen-pin" title={formatFingerprint(profile.fingerprint)}>
                            {profile.fingerprint.slice(0, 10)}
                          </span>
                        </label>
                        <button
                          type="button"
                          className="icon-button screen-remove"
                          onClick={() => onRemove(profile.id)}
                          aria-label={`删除 ${profile.name}`}
                        >
                          <Icon name="trash" size={16} />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </>
            ) : (
              <div className="empty-screens">
                <div className="empty-icon">
                  <Icon name="monitor" size={24} />
                </div>
                <h3>还没有画面</h3>
                <p>先在运行 VNC 的电脑上启动 DLink 网关，然后导入它生成的配对文件。</p>
                <button type="button" className="button button-primary button-small" onClick={onOpenImport}>
                  <Icon name="upload" size={15} /> 导入 pairing.json
                </button>
              </div>
            )}
          </section>

          <section className="panel preview-panel">
            <header className="panel-head">
              <div>
                <p className="eyebrow">WALL PREVIEW</p>
                <h2>布局预览</h2>
              </div>
              <span className="pill pill-quiet">{GRID_LABELS[settings.grid]}</span>
            </header>

            <div
              className={`wall-preview${selectedProfiles.length ? '' : ' is-empty'}`}
              style={{
                gridTemplateColumns: `repeat(${grid.cols}, minmax(0, 1fr))`,
                gridTemplateRows: `repeat(${grid.rows}, minmax(0, 1fr))`,
              }}
            >
              {selectedProfiles.length ? (
                selectedProfiles.map((profile, index) => (
                  <div key={profile.id} className={`preview-tile tile-${index % 4}`}>
                    <span className="preview-index">{String(index + 1).padStart(2, '0')}</span>
                    <span className="preview-name">{profile.name}</span>
                    <span className="preview-line" />
                  </div>
                ))
              ) : (
                <div className="preview-empty">
                  <Icon name="grid" size={22} />
                  <p>选择左侧画面以预览多屏墙</p>
                </div>
              )}
            </div>

            <div className="preview-meta">
              <span>
                <Icon name="shield" size={14} />
                {selectedProfiles.length
                  ? `${selectedProfiles.length} 个固定证书端点`
                  : '等待选择画面'}
              </span>
              <button type="button" className="text-button" onClick={onOpenSettings}>
                调整布局
              </button>
            </div>

            <div className="connect-row">
              <div>
                <strong>{selectedProfiles.length ? '准备开始控制' : '先选择要连接的画面'}</strong>
                <span>
                  {selectedProfiles.length
                    ? selectedProfiles.map((profile) => profile.name).join(' · ')
                    : '每块画面使用独立加密通道'}
                </span>
              </div>
              <button type="button" className="button button-primary connect-button" disabled={!selectedProfiles.length} onClick={onConnect}>
                开始控制
                <Icon name="arrow-left" size={17} />
              </button>
            </div>
          </section>
        </div>

        <div className="lower-grid">
          <section className="panel setup-panel">
            <header className="panel-head">
              <div>
                <p className="eyebrow">QUICK START</p>
                <h2>本机网关</h2>
              </div>
              <span className="pill pill-quiet">niri / wayvnc</span>
            </header>
            <p className="panel-lede">
              每个输出启动一个 wayvnc，DLink 网关只代理你明确列出的回环端口。
            </p>
            <ol className="steps">
              <li>
                <span>01</span>
                <div>
                  <strong>生成证书与配对</strong>
                  <code>pnpm gateway:setup -- --ports 5900,5901 --host &lt;LAN-IP&gt;</code>
                  <button type="button" className="copy-inline" onClick={() => copy('pnpm gateway:setup -- --ports 5900,5901 --host <LAN-IP>')}>
                    <Icon name="copy" size={13} /> 复制
                  </button>
                </div>
              </li>
              <li>
                <span>02</span>
                <div>
                  <strong>启动加密网关</strong>
                  <code>pnpm gateway</code>
                </div>
              </li>
              <li>
                <span>03</span>
                <div>
                  <strong>导入 pairing.json</strong>
                  <p>文件位于 <code>gateway/.state/pairing.json</code>。Android 与 Windows 使用同一份。</p>
                </div>
              </li>
            </ol>
          </section>

          <section className="panel security-panel">
            <header className="panel-head">
              <div>
                <p className="eyebrow">SECURITY MODEL</p>
                <h2>默认安全</h2>
              </div>
              <Icon name="shield" size={22} />
            </header>
            <ul className="security-list">
              <li>
                <strong>证书固定</strong>
                <span>应用只信任配对文件中记录的网关指纹，换机或换证书立即失败。</span>
              </li>
              <li>
                <strong>仅回环上游</strong>
                <span>网关不能连接任意地址，客户端无法把它当作代理。</span>
              </li>
              <li>
                <strong>密码不落盘</strong>
                <span>VNC 密码保存在本次会话内存，退出应用即清除。</span>
              </li>
            </ul>
          </section>
        </div>
      </main>

      <div className="connect-dock">
        <div>
          <strong>{selectedProfiles.length ? `${selectedProfiles.length} 个画面已选中` : '未选择画面'}</strong>
          <span>{settings.broadcastInput ? '按键将广播到全部画面' : '虚拟键盘发送到焦点画面'}</span>
        </div>
        <button type="button" className="button button-primary" disabled={!selectedProfiles.length} onClick={onConnect}>
          开始控制
        </button>
      </div>
    </div>
  );
}
