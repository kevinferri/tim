import { ExtendedError } from "socket.io/dist/namespace";
import jwt, { JwtPayload } from "jsonwebtoken";
import { getInitialActiveUserState } from "./lib/user-change-handler";
import { AppSocket, SocketUserIdentity } from "./lib/socket";

function invalidCredentialsError(next: (err?: ExtendedError) => void) {
  next(new Error("Invalid credentials"));
}

// Picks fields rather than spreading: socket.data.user is broadcast to other members.
function toIdentity(payload: SocketUserIdentity): SocketUserIdentity {
  return {
    id: payload.id,
    name: payload.name,
    displayName: payload.displayName,
    imageUrl: payload.imageUrl,
    status: payload.status,
    lastStatusUpdate: payload.lastStatusUpdate,
    createdAt: payload.createdAt,
  };
}

export function middleware(
  socket: AppSocket,
  next: (err?: ExtendedError) => void,
) {
  const token = socket.handshake.auth.token;
  if (!token) return invalidCredentialsError(next);

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET, {
      algorithms: ["HS256"],
    }) as JwtPayload & SocketUserIdentity;

    socket.data.user = {
      ...toIdentity(payload),
      state: getInitialActiveUserState(),
    };
  } catch {
    return invalidCredentialsError(next);
  }

  next();
}
