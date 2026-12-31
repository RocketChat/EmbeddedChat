import { getRCAppBaseURL } from "./getRCAppBaseURL";

export const getRCAppInfo = async (host: string) => {
  try {
    const rcAppBaseUrl = getRCAppBaseURL(host).replace(/\/+$/, "");
    const infoUrl = `${rcAppBaseUrl}/info`;
    const response = await fetch(infoUrl);
    if (!response.ok) {
      return null;
    }
    const info = await response.json();
    return info;
  } catch {
    return null;
  }
};
