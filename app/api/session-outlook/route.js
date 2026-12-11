import {getState} from "@/lib/state";
import {getSessionOutlook} from "@/lib/session-intelligence";
export const dynamic="force-dynamic";
export const runtime="nodejs";
export async function GET(){const state=await getState();return Response.json(getSessionOutlook(state),{headers:{"Cache-Control":"no-store"}});}
