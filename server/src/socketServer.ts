import type { Server as HttpServer } from "node:http";
import { Server } from "socket.io";
import { verifyToken } from "./auth.js";
import { prisma } from "./db.js";
import { canUseOutlet } from "./rbac.js";

let io: Server | undefined;

// One room per cafe. Station rooms (kitchen screens task) add ":station:{type}" (Section 8).
function outletRoom(companyId: string, outletId: string): string {
  return `${companyId}:outlet:${outletId}`;
}

// Staff connect with their login token; a table-QR guest with the table's qrToken.
async function findRoom(auth: Record<string, unknown>): Promise<string | null> {
  if (typeof auth.qrToken === "string") {
    const table = await prisma.cafeTable.findFirst({
      where: { qrToken: auth.qrToken, isActive: true },
    });
    return table && outletRoom(table.companyId, table.outletId);
  }

  const claims = await verifyToken(String(auth.token));
  if (!claims) return null;
  const outlet = await prisma.outlet.findFirst({
    where: {
      id: String(auth.outletId),
      companyId: claims.companyId,
      isActive: true,
    },
  });
  if (!outlet || !canUseOutlet(claims, outlet.id)) return null;
  return outletRoom(claims.companyId, outlet.id);
}

export function startSocketServer(httpServer: HttpServer) {
  io = new Server(httpServer);
  io.use(async (socket, next) => {
    try {
      const room = await findRoom(socket.handshake.auth);
      if (!room) return next(new Error("Not allowed"));
      await socket.join(room);
      return next();
    } catch {
      return next(new Error("Server error"));
    }
  });
}

// Sends one message to every open screen of one cafe
export function sendToOutlet(
  companyId: string,
  outletId: string,
  event: string,
  data: unknown,
) {
  io?.to(outletRoom(companyId, outletId)).emit(event, data);
}
