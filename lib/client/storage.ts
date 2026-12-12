const PREFIX = "rolecall:token:";

function key(code: string): string {
  return `${PREFIX}${code.toUpperCase()}`;
}

export function saveToken(code: string, token: string): void {
  try {
    localStorage.setItem(key(code), token);
  } catch {
    // Private browsing or storage disabled: the session still works until reload.
  }
}

export function loadToken(code: string): string | null {
  try {
    return localStorage.getItem(key(code));
  } catch {
    return null;
  }
}

export function clearToken(code: string): void {
  try {
    localStorage.removeItem(key(code));
  } catch {
    // Ignore.
  }
}
