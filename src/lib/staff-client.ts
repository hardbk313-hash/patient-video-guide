let staffToken = "";

export function setStaffToken(token: string) {
  staffToken = token;
}

export function getStaffToken() {
  return staffToken;
}

export function clearStaffToken() {
  staffToken = "";
}

export async function staffFetch(input: RequestInfo | URL, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  if (staffToken) headers.set("Authorization", `Bearer ${staffToken}`);
  return fetch(input, { ...init, headers, cache: "no-store", credentials: "same-origin" });
}

export async function endStaffVisit() {
  const token = staffToken;
  clearStaffToken();
  try {
    await fetch("/api/staff/logout", {
      method: "POST",
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      cache: "no-store",
      credentials: "same-origin",
      keepalive: true,
    });
  } catch {
    // The in-memory token is already cleared for this visit.
  }
}
