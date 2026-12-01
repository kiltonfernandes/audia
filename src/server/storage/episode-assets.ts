import "server-only";

import { getBoxDownloadUrl } from "./box";
import { createEpisodeAssetDownloadUrl as getR2DownloadUrl } from "./r2";

export function createEpisodeAssetDownloadUrl(key: string, fileName?: string) {
  return key.startsWith("box:") ? getBoxDownloadUrl(key.slice(4)) : getR2DownloadUrl(key, fileName);
}
