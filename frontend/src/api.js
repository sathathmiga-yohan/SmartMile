import axios from "axios";

const baseURL =
  import.meta.env.VITE_API_BASE_URL || "http://localhost:8000/api/v1";
const client = axios.create({ baseURL, withCredentials: true, timeout: 15000 });
const authClient = axios.create({
  baseURL,
  withCredentials: true,
  timeout: 15000,
  headers: { "X-Velora-CSRF": "1" },
});
let accessToken = null;
let refreshInFlight;
let sessionListener;

function updateSession(session) {
  accessToken = session?.access_token ?? null;
  sessionListener?.(session?.user ?? null);
  return session?.user ?? null;
}
export function observeSession(listener) {
  sessionListener = listener;
}
export function refresh() {
  refreshInFlight ??= authClient
    .post("/auth/refresh")
    .then(({ data }) => updateSession(data))
    .catch((error) => {
      if ([401, 403].includes(error.response?.status))
        return updateSession(null);
      throw error;
    })
    .finally(() => {
      refreshInFlight = undefined;
    });
  return refreshInFlight;
}
export async function login(values) {
  if (refreshInFlight) await refreshInFlight.catch(() => {});
  return updateSession((await authClient.post("/auth/login", values)).data);
}
export async function logout() {
  if (refreshInFlight) await refreshInFlight.catch(() => {});
  await authClient.post("/auth/logout");
  updateSession(null);
}
client.interceptors.request.use((config) => {
  if (accessToken && !config.publicRequest)
    config.headers.Authorization = "Bearer " + accessToken;
  return config;
});
client.interceptors.response.use(
  (response) => response,
  async (error) => {
    const config = error.config;
    if (
      error.response?.status !== 401 ||
      !config ||
      config.publicRequest ||
      config.retried ||
      config.signal?.aborted
    )
      throw error;
    config.retried = true;
    if (
      config.headers.Authorization === "Bearer " + accessToken ||
      !accessToken
    ) {
      if (!(await refresh())) throw error;
    }
    return client(config);
  },
);
export const api = client;
export const publicRequest = { publicRequest: true };
export function errorText(error) {
  return (
    error?.response?.data?.fields
      ?.map(
        (issue) =>
          issue.field.split(".").at(-1).replaceAll("_", " ") +
          " — " +
          issue.message,
      )
      .join(" · ") ||
    error?.response?.data?.detail ||
    (error?.response
      ? "Unable to complete this request."
      : "Unable to reach SmartMile. Check your connection and retry.")
  );
}
export function imageURL(path) {
  return path?.startsWith("/uploads/")
    ? new URL(baseURL, window.location.href).origin + path
    : path;
}
