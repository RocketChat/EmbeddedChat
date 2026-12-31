import { ROCKETCHAT_APP_ID } from "./constants";

export const getRCAppBaseURL = (host: string) => {
  const normalizedHost = host.endsWith("/") ? host : `${host}/`;
  const url = new URL(`api/apps/public/${ROCKETCHAT_APP_ID}`, normalizedHost);
  return url.toString();
};
