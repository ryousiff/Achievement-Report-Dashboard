import { auth, drive } from "googleapis/build/src/apis/drive";
import { slides } from "googleapis/build/src/apis/slides";

/** Only the Google APIs this app uses. Importing "googleapis" itself loads the types and code of every
 * Google product, which made the production build need more than 2 GB of memory and fail on the server. */
export const google = { auth, drive, slides };
