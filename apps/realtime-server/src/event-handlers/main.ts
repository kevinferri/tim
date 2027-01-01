import { AppServer, AppSocket } from "../lib/socket";
import {
  handleDeleteMessage,
  handleEditMessage,
  handleSendMessage,
  handleShuffleGif,
} from "./messages";
import {
  handleClientConnected,
  handleClientDisconnected,
  handleClientDisconnecting,
} from "./socket";
import { handleJoinRoom, handleLeaveRoom } from "./rooms";
import { handleOnAny, handleOnAnyOutgoing } from "./any";
import { handleDeletedTopic, handleUpsertedTopic } from "./topics";
import { handleToggleHighlight } from "./highlights";
import { handleDeletedCircle, handleUpsertedCircle } from "./circles";
import { handleCircleNotificationsChanged } from "./notifications";
import { handleGameEventPosted } from "./game-events";
import { handleCasino } from "./casino";
import { handleNews } from "./news";
import {
  handleUserClickedLink,
  handleUserExpandedImage,
  handleUserStartedTyping,
  handleUserStoppedTyping,
  handleUserTabBlurred,
  handleUserTabFocused,
  handleUserUpdatedStatus,
  handleUserUpdatedProfile,
} from "./user-activity";

import { SocketEvent } from "@tim/socket-types";

export { SocketEvent };

export type HandlerArgs = {
  server: AppServer;
  socket: AppSocket;
};

export function registerEventHandlers(server: AppServer) {
  server.on(SocketEvent.Connection, (socket) => {
    socket.use((_, next) => {
      if (!socket.data.user) {
        return next(new Error("Unauthorized"));
      }

      next();
    });

    handleOnAny({ socket, server });
    handleOnAnyOutgoing({ socket, server });

    handleClientConnected({ socket, server });
    handleClientDisconnecting({ socket, server });
    handleClientDisconnected({ socket, server });

    handleJoinRoom({ socket, server });
    handleLeaveRoom({ socket, server });

    handleSendMessage({ socket, server });
    handleDeleteMessage({ socket, server });
    handleEditMessage({ socket, server });
    handleShuffleGif({ socket, server });

    handleUpsertedCircle({ socket, server });
    handleDeletedCircle({ socket, server });

    handleUpsertedTopic({ socket, server });
    handleDeletedTopic({ socket, server });

    handleToggleHighlight({ socket, server });

    handleCircleNotificationsChanged({ socket, server });

    handleGameEventPosted({ socket, server });

    handleCasino({ socket, server });

    handleNews({ socket, server });

    handleUserTabFocused({ socket, server });
    handleUserTabBlurred({ socket, server });
    handleUserStartedTyping({ socket, server });
    handleUserStoppedTyping({ socket, server });
    handleUserExpandedImage({ socket, server });
    handleUserClickedLink({ socket, server });
    handleUserUpdatedStatus({ socket, server });
    handleUserUpdatedProfile({ socket, server });
  });
}
