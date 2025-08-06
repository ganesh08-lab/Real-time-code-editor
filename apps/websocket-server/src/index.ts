import http from "http";
import { WebSocketServer } from "ws";
import { createClient } from "redis";

const server = http.createServer();
const wss = new WebSocketServer({ server });
const pubSubClient = createClient();

// Storage for rooms and their users
const rooms: any = {};

// Storage for room cleanup timers
const roomCleanupTimers: any = {};

// Helper to generate a unique 6-digit room ID
function generateRoomId() {
  let id;
  do {
    id = Math.floor(100000 + Math.random() * 900000).toString(); // 6-digit random number
  } while (rooms[id]);
  return id;
}

// Helper to schedule room cleanup
function scheduleRoomCleanup(roomId: string) {
  // Clear existing timer if any
  if (roomCleanupTimers[roomId]) {
    clearTimeout(roomCleanupTimers[roomId]);
  }
  
  // Schedule cleanup after 30 seconds
  roomCleanupTimers[roomId] = setTimeout(() => {
    if (rooms[roomId] && rooms[roomId].length === 0) {
      console.log(`Cleaning up empty room ${roomId} after timeout`);
      delete rooms[roomId];
      delete roomCleanupTimers[roomId];
      pubSubClient.unsubscribe(roomId);
    }
  }, 30000); // 30 seconds
}

// Helper to cancel room cleanup
function cancelRoomCleanup(roomId: string) {
  if (roomCleanupTimers[roomId]) {
    clearTimeout(roomCleanupTimers[roomId]);
    delete roomCleanupTimers[roomId];
  }
}

async function process() {
  pubSubClient.on("error", (err) =>
    console.log("Redis PubSub Client Error", err)
  );

  wss.on("connection", (ws, req) => {
    console.log("Connection established");

    const queryParams = new URLSearchParams(req.url?.split("?")[1]);
    let roomId = queryParams.get("roomId"); // Get roomId from query param if provided
    const userId = queryParams.get("id"); // Get userId from query param
    const userName = queryParams.get("name"); // Get name from query param
    console.log("User id", userId);
    console.log("Room id", roomId);
    console.log("Name", userName);
    
    // Validate required parameters
    if (!userId || !userName) {
      console.error("Missing required parameters: userId or userName");
      ws.close(1008, "Missing required parameters");
      return;
    }

    // If no roomId, generate a new roomId and add the user as the first member
    if (roomId == null || roomId == "") {
      // Create new room
      roomId = generateRoomId();
      rooms[roomId] = [];
      console.log(`Generated new room ID: ${roomId} for user: ${userName}`);
      console.log(`Available rooms:`, Object.keys(rooms));
      
      // Add user to room first
      rooms[roomId].push({ userId, ws, name: userName });
      
      ws.send(
        JSON.stringify({
          isNewRoom: true,
          type: "roomId",
          roomId,
          message: `Created new room with ID: ${roomId}`,
        })
      );
      console.log(`Created new room with ID: ${roomId}`);
    } else if (!rooms[roomId]) {
      // Room doesn't exist, reject the join request
      console.log(`Room ${roomId} doesn't exist, rejecting join request`);
      console.log(`Available rooms:`, Object.keys(rooms));
      ws.send(
        JSON.stringify({
          isNewRoom: false,
          type: "roomId",
          roomId: null,
          message: `Room ${roomId} doesn't exist. Please check the room ID and try again.`,
        })
      );
      ws.close(1000, "Room not found");
      return;
    } else {
      // Join existing room
      console.log(`Joining existing room with ID: ${roomId}`);
      console.log(`Available rooms:`, Object.keys(rooms));
      
      // Cancel any pending cleanup for this room
      cancelRoomCleanup(roomId);
      
      // Add user to room first
      rooms[roomId].push({ userId, ws, name: userName });
      
      ws.send(
        JSON.stringify({
          isNewRoom: false,
          type: "roomId",
          roomId,
          message: `Joined room with ID: ${roomId}`,
        })
      );
    }
    
    // Send updated users list to all users in the room
    const users = rooms[roomId].map((user: any) => ({
      id: user.userId,
      name: user.name,
    }));
    
    console.log(`Broadcasting users list to ${rooms[roomId].length} users in room ${roomId}:`, users);
    
    rooms[roomId].forEach((user: any) => {
      console.log(`Sending users list to user ${user.name} (${user.userId})`);
      user.ws.send(JSON.stringify({ type: "users", users }));
    });

    console.log("all room", rooms);

    pubSubClient.subscribe(roomId, (message) => {
      // Broadcast message to all users in the room
      rooms[roomId].forEach((user: any) => {
        if (user.userId === userId) {
          user.ws.send(JSON.stringify({ type: "output", message }));
          console.log("Output sent to user id", user.id);
        }
      });
    });

    ws.on("message", (message) => {
      const data = JSON.parse(message.toString());

      console.log("Message received", data.type, data);
      
      // Handle test messages
      if (data.type === "test") {
        console.log("Test message received from:", data.name, "in room:", roomId);
        // Echo back to confirm connection
        ws.send(JSON.stringify({
          type: "testResponse",
          message: "WebSocket connection confirmed",
          receivedFrom: data.name
        }));
        return;
      }

      // Handle ping messages for health check
      if (data.type === "ping") {
        console.log("Ping received from:", data.userId, "in room:", roomId);
        ws.send(JSON.stringify({
          type: "pong",
          timestamp: data.timestamp
        }));
        return;
      }

      // handle request from user and send it all back to all users in the room
      if (data.type === "requestToGetUsers") {
        const users = rooms[roomId].map((user: any) => ({
          id: user.userId,
          name: user.name,
        }));
        console.log("request recived");

        rooms[roomId].forEach((user: any) => {
          user.ws.send(JSON.stringify({ type: "users", users: users }));
        });
      }

      // request for starter data on new user join
      if (data.type == "requestForAllData") {
        

        const otherUser = rooms[roomId].find(
          (user: any) => user.userId !== userId
        );
        if (otherUser) {
          console.log("sending request to", otherUser.name);
          otherUser.ws.send(
            JSON.stringify({
              type: "requestForAllData",
              userId: userId,
            })
          );
        }
      }

      // handle code change and send it to all users in the room
      if (data.type === "code") {
        rooms[roomId].forEach((user: any) => {
          if (user.userId != userId) {
            user.ws.send(JSON.stringify({ type: "code", code: data.code }));
          }
        });
      }
      // handle input change and send it to all users in the room
      if (data.type === "input") {
        rooms[roomId].forEach((user: any) => {
          if (user.userId != userId) {
            user.ws.send(JSON.stringify({ type: "input", input: data.input }));
          }
        });
      }

      // handle language change and send it to all users in the room
      if (data.type === "language") {
        rooms[roomId].forEach((user: any) => {
          if (user.userId != userId) {
            user.ws.send(
              JSON.stringify({ type: "language", language: data.language })
            );
          }
        });
      }

      // handle submit button status
      if (data.type === "submitBtnStatus") {
        rooms[roomId].forEach((user: any) => {
          if (user.userId != userId) {
            user.ws.send(
              JSON.stringify({
                type: "submitBtnStatus",
                value: data.value,
                isLoading: data.isLoading,
              })
            );
          }
        });
      }

      // handle user added
      if (data.type === "users") {
        rooms[roomId].forEach((user: any) => {
          if (user.userId != userId) {
            user.ws.send(JSON.stringify({ type: "users", users: data.users }));
          }
        });
      }

      // send all data to new user
      if (data.type === "allData") {
       
        
        rooms[roomId].forEach((user: any) => {
          if (user.userId === data.userId) {
            console.log("sending all data to", user.name , "and data is", data);
            
            user.ws.send(
              JSON.stringify({
                type: "allData",
                code: data.code,
                input: data.input,
                language: data.language,
                currentButtonState: data.currentButtonState,
                isLoading: data.isLoading,
              })
            );
          }
        });
      }

      // send current cursor position to all users in the room
      if (data.type === "cursorPosition") {
        rooms[roomId].forEach((user: any) => {
          if (user.userId != userId) {
            user.ws.send(
              JSON.stringify({
                type: "cursorPosition",
                cursorPosition: data.cursorPosition,
                userId: userId,
              })
            );
          }
        });
      }

      // handle video call join - notify other users
      if (data.type === "video-call-join") {
        console.log(`🎥 [SERVER] User ${data.userName} (${data.userId}) joined video call in room ${roomId}`);
        console.log(`🎥 [SERVER] Room ${roomId} has ${rooms[roomId]?.length || 0} users total`);
        
        if (!rooms[roomId]) {
          console.log(`🎥 [SERVER] ERROR: Room ${roomId} not found!`);
          return;
        }
        
        // Send list of existing users to the new joiner
        const existingUsers = rooms[roomId]
          .filter((user: any) => user.userId !== userId)
          .map((user: any) => ({ userId: user.userId, userName: user.name }));
        
        console.log(`🎥 [SERVER] Sending user list to joiner:`, existingUsers);
        ws.send(JSON.stringify({
          type: "video-call-user-list",
          users: existingUsers
        }));
        
        // Notify other users about the new joiner
        let notifiedCount = 0;
        rooms[roomId].forEach((user: any) => {
          if (user.userId !== userId) {
            console.log(`🎥 [SERVER] Notifying user ${user.name} (${user.userId}) about new joiner`);
            try {
              user.ws.send(JSON.stringify({
                type: "video-call-user-joined",
                userId: data.userId,
                userName: data.userName
              }));
              notifiedCount++;
            } catch (error) {
              console.log(`🎥 [SERVER] ERROR sending to user ${user.userId}:`, error);
            }
          }
        });
        console.log(`🎥 [SERVER] Notified ${notifiedCount} users about video call join`);
      }

      // handle video toggle notifications
      if (data.type === "video-toggle") {
        console.log(`🎥 [SERVER] User ${userId} toggled video: ${data.isVideoEnabled}`);
        let notifiedCount = 0;
        rooms[roomId].forEach((user: any) => {
          if (user.userId !== userId) {
            console.log(`🎥 [SERVER] Notifying user ${user.name} about video toggle`);
            try {
              user.ws.send(JSON.stringify({
                type: "video-toggle",
                userId: data.userId,
                isVideoEnabled: data.isVideoEnabled
              }));
              notifiedCount++;
            } catch (error) {
              console.log(`🎥 [SERVER] ERROR sending video toggle to user ${user.userId}:`, error);
            }
          }
        });
        console.log(`🎥 [SERVER] Notified ${notifiedCount} users about video toggle`);
      }

      // handle audio toggle notifications
      if (data.type === "audio-toggle") {
        console.log(`🎥 [SERVER] User ${userId} toggled audio: ${data.isAudioEnabled}`);
        let notifiedCount = 0;
        rooms[roomId].forEach((user: any) => {
          if (user.userId !== userId) {
            console.log(`🎥 [SERVER] Notifying user ${user.name} about audio toggle`);
            try {
              user.ws.send(JSON.stringify({
                type: "audio-toggle",
                userId: data.userId,
                isAudioEnabled: data.isAudioEnabled
              }));
              notifiedCount++;
            } catch (error) {
              console.log(`🎥 [SERVER] ERROR sending audio toggle to user ${user.userId}:`, error);
            }
          }
        });
        console.log(`🎥 [SERVER] Notified ${notifiedCount} users about audio toggle`);
      }

      // handle chat messages and send to all users in the room
      if (data.type === "chat") {
        console.log("Broadcasting chat message to", rooms[roomId].length, "users");
        console.log("Room users:", rooms[roomId].map((u: any) => ({ id: u.userId, name: u.name })));
        
        const chatData = {
          type: "chat",
          message: data.message,
          userId: data.userId,
          userName: data.userName,
          timestamp: data.timestamp
        };
        
        // Broadcast to ALL users in the room (including sender)
        rooms[roomId].forEach((user: any) => {
          console.log("Sending chat to user:", user.name, chatData);
          user.ws.send(JSON.stringify(chatData));
        });
      }
    });

    ws.on("close", () => {
      console.log(`User ${userName} (${userId}) disconnected from room ${roomId}`);
      console.log(`Room ${roomId} users before disconnect:`, rooms[roomId]?.map((u: any) => u.name));
      
      // remove user from room (with safety check)
      if (rooms[roomId]) {
        rooms[roomId] = rooms[roomId].filter(
          (user: any) => user.userId !== userId
        );

        console.log(`Room ${roomId} users after disconnect:`, rooms[roomId]?.map((u: any) => u.name));

        // send updated users list to all users in the room
        const updatedUsers = rooms[roomId].map((user: any) => ({
          id: user.userId,
          name: user.name,
        }));
        rooms[roomId].forEach((user: any) => {
          user.ws.send(JSON.stringify({ type: "users", users: updatedUsers }));
        });
      } else {
        console.log(`Room ${roomId} does not exist or was already cleaned up`);
      }
      
      // Notify remaining users about video call user leaving (with safety check)
      if (rooms[roomId]) {
        rooms[roomId].forEach((user: any) => {
          try {
            user.ws.send(JSON.stringify({
              type: "video-call-user-left",
              userId: userId,
              userName: userName
            }));
            console.log(`🎥 [SERVER] Notified user ${user.name} about user ${userName} leaving video call`);
          } catch (error) {
            console.log(`🎥 [SERVER] ERROR notifying user ${user.userId} about user leaving:`, error);
          }
        });
      }
      scheduleRoomCleanup(roomId);

      console.log("Available rooms after disconnect:", Object.keys(rooms));
    });
  });

  wss.on("listening", () => {
    const addr: any = server.address();
    console.log(`Server listening on port ${addr.port}`);
  });

  server.listen(5001, '0.0.0.0', () => {
    console.log("web socket server started on 5001");
  });
}
async function main() {
  try {
    await pubSubClient.connect();
    await process();
    console.log("Redis Client Connected");
  } catch (error) {
    console.log("Failed to connect to Redis", error);
  }
}

main();
