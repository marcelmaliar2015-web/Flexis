// Typed wrappers for the Rust commands (src-tauri/src/commands.rs).
import { invoke } from "./bridge";
import type { Account, Bootstrap, PairingTicket, PopupInit, ServerInfo, SettingsPatch, UiSettings, UpdateUi } from "./types";

export const api = {
  bootstrap: () => invoke<Bootstrap>("get_bootstrap"),
  checkServer: (url: string) => invoke<ServerInfo>("check_server", { url }),
  startPairing: (origin: string, deviceName: string) => invoke<PairingTicket>("start_pairing", { origin, deviceName }),
  cancelPairing: () => invoke<void>("cancel_pairing"),
  openPairingPage: () => invoke<void>("open_pairing_page"),
  openUrl: (url: string) => invoke<void>("open_url", { url }),
  updateSettings: (patch: SettingsPatch) => invoke<UiSettings>("update_settings", { patch }),
  setPause: (until: number | null, indefinite = false) => invoke<UiSettings>("set_pause", { until, indefinite }),
  refreshAccount: () => invoke<Account | null>("refresh_account"),
  sendTestNotification: () => invoke<void>("send_test_notification"),
  openLogsFolder: () => invoke<void>("open_logs_folder"),
  reconnectNow: () => invoke<void>("reconnect_now"),
  signOut: () => invoke<{ serverConfirmed: boolean }>("sign_out"),
  checkForUpdates: () => invoke<UpdateUi>("check_for_updates"),
  installUpdate: () => invoke<void>("install_update"),
  markRead: (ids?: string[]) => invoke<void>("mark_read", { ids: ids ?? null }),
  // Popup window
  popupReady: () => invoke<PopupInit>("popup_ready"),
  popupLayout: (height: number) => invoke<void>("popup_layout", { height }),
  popupOpen: (mailId?: string | null) => invoke<void>("popup_open", { mailId: mailId ?? null }),
};
