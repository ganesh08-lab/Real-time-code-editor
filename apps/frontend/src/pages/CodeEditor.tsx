import React, { useState, useEffect, useRef } from "react";
import MonacoEditor from '@monaco-editor/react';
import { userAtom } from "../atoms/userAtom";
import { useRecoilState } from "recoil";
import { AiOutlineLoading3Quarters, AiOutlineCopy, AiOutlineCheck, AiOutlineUser, AiOutlineCode, AiOutlineConsoleSql, AiOutlineVideoCamera } from "react-icons/ai"; // Import icons
import { socketAtom } from "../atoms/socketAtom";
import { useNavigate, useParams } from "react-router-dom";
import { connectedUsersAtom } from "../atoms/connectedUsersAtom";
import { IP_ADDRESS } from "../Globle";
import Chat from "../components/Chat";
import VideoCall from "../components/VideoCall";

const CodeEditor: React.FC = () => {
  const [code, setCode] = useState<any>("// Write your code here...");
  const [language, setLanguage] = useState("javascript");
  const [output, setOutput] = useState<string[]>([]); // Output logs
  const [socket, setSocket] = useRecoilState<WebSocket | null>(socketAtom);
  const [isLoading, setIsLoading] = useState(false); // Loading state
  const [currentButtonState, setCurrentButtonState] = useState("Submit Code");
  const [input, setInput] = useState<string>(""); // Input for code
  const [user, setUser] = useRecoilState(userAtom);
  const [copied, setCopied] = useState(false); // For room ID copy functionality
  const [codeCopied, setCodeCopied] = useState(false); // For code copy functionality
  const [chatMessages, setChatMessages] = useState<any[]>([]); // Chat messages
  const [newMessage, setNewMessage] = useState(""); // New chat message
  const navigate = useNavigate();
  
  // Ref to track if socket has been initialized
  const socketInitializedRef = useRef(false);

  // multipleyer state
  const [connectedUsers, setConnectedUsers] = useRecoilState<any[]>(connectedUsersAtom);
  const parms = useParams();

  // Copy room ID to clipboard functionality
  const copyRoomIdToClipboard = async () => {
    const roomId = user.roomId || parms.roomId;
    if (!roomId) {
      console.error("No room ID available to copy");
      return;
    }
    try {
      await navigator.clipboard.writeText(roomId);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error("Failed to copy room ID: ", err);
    }
  };

  // Copy code to clipboard functionality
  const copyCodeToClipboard = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCodeCopied(true);
      setTimeout(() => setCodeCopied(false), 2000);
    } catch (err) {
      console.error("Failed to copy code: ", err);
    }
  };

  // Send chat message
  const sendChatMessage = (message: string) => {
    if (socket && message.trim()) {
      const chatData = {
        type: "chat",
        message: message,
        userId: user?.id,
        userName: user?.name,
        timestamp: new Date().toISOString()
      };
      console.log("Sending chat message:", chatData);
      socket.send(JSON.stringify(chatData));
    } else {
      console.log("Cannot send chat message:", { socket: !!socket, message, user });
    }
  };

  // Handle code changes
  const handleCodeChange = (value: string | undefined) => {
    if (value !== undefined) {
      setCode(value);
      if (socket) {
        socket.send(JSON.stringify({ type: "code", code: value }));
      }
    }
  };

  // Handle input changes
  const handleInputChange = (e: any) => {
    const value = e.target.value;
    setInput(value);
    if (socket) {
      socket.send(JSON.stringify({ type: "input", input: value }));
    }
  };

  // Handle language changes
  const handleLanguageChange = (value: any) => {
    setLanguage(value);
    if (socket) {
      socket.send(JSON.stringify({ type: "language", language: value }));
    }
  };

  // Handle button status changes
  const handleButtonStatus = (value: any, isLoading: any) => {
    setCurrentButtonState(value);
    setIsLoading(isLoading);
    if (socket) {
      socket.send(JSON.stringify({ type: "submitBtnStatus", value, isLoading }));
    }
  };

  // Handle editor mount
  const handleEditorDidMount = (editor: any, monaco: any) => {
    editor.focus();
  };

  // Handle cursor position changes
  const handleCursorPositionChange = (event: any) => {
    if (socket) {
      socket.send(JSON.stringify({
        type: "cursorPosition",
        cursorPosition: event.position
      }));
    }
  };

  // Handle code submission
  const handleSubmit = async () => {
    if (!code.trim()) return;

    setIsLoading(true);
    setCurrentButtonState("Running...");

    try {
      const res = await fetch(`http://${IP_ADDRESS}:3001/submit`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          code,
          language,
          roomId: user?.roomId || parms.roomId,
          input,
        }),
      });

      if (res.ok) {
        console.log("Code submitted successfully");
      } else {
        console.error("Failed to submit code");
      }
    } catch (error) {
      console.error("Error submitting code:", error);
    } finally {
      setIsLoading(false);
      setCurrentButtonState("Submit Code");
    }
  };

  // WebSocket connection is already established in Register.tsx
  // No need to create another connection here

  // Users list is now handled by Register component and passed via connectedUsersAtom
  // No need to request it again here

  // WebSocket message handling
  useEffect(() => {
    if (!socket) return;

    const handleMessage = (event: MessageEvent) => {
      try {
        const data = JSON.parse(event.data);
        console.log("Message received:", data.type, data);

        switch (data.type) {
          case "code":
            if (data.code !== code) {
              setCode(data.code);
            }
            break;

          case "input":
            if (data.input !== input) {
              setInput(data.input);
            }
            break;

          case "language":
            if (data.language !== language) {
              setLanguage(data.language);
            }
            break;

          case "output":
            setOutput(prev => [...prev, data.message]);
            break;

          case "users":
            console.log("🔄 [DEBUG] Setting connected users:", data.users);
            setConnectedUsers(data.users);
            break;

          case "submitBtnStatus":
            setCurrentButtonState(data.value);
            setIsLoading(data.isLoading);
            break;

          case "allData":
            if (data.code) setCode(data.code);
            if (data.input) setInput(data.input);
            if (data.language) setLanguage(data.language);
            if (data.currentButtonState) setCurrentButtonState(data.currentButtonState);
            if (data.isLoading !== undefined) setIsLoading(data.isLoading);
            break;

          case "cursorPosition":
            // Handle cursor position updates if needed
            break;

          case "testResponse":
            console.log("WebSocket test response received:", data);
            break;

          case "chat":
            console.log("Received chat message:", data);
            setChatMessages(prev => [...prev, {
              id: Date.now().toString(),
              message: data.message,
              userId: data.userId,
              userName: data.userName,
              timestamp: data.timestamp
            }]);
            break;

          // Video call messages - let VideoCall component handle these
          case "video-call-join":
          case "video-call-user-joined":
          case "video-call-user-left":
          case "video-call-user-list":
          case "video-toggle":
          case "audio-toggle":
            // These are handled by VideoCall component, just pass through
            break;

          default:
            console.log("Unknown message type:", data.type);
        }
      } catch (error) {
        console.error("Error parsing WebSocket message:", error);
      }
    };

    socket.addEventListener("message", handleMessage);

    return () => {
      socket.removeEventListener("message", handleMessage);
    };
  }, [socket, code, input, language]);

  // Note: WebSocket cleanup is handled globally, not per component
  // Removing cleanup to prevent connection closure during navigation

  if (!user) {
    navigate("/register");
    return null;
  }

  return (
    <div className="min-h-screen bg-gray-900 text-white">
      {/* Header */}
      <div className="bg-gray-800 border-b border-gray-700 px-6 py-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-6">
            <h1 className="text-xl font-bold">Collaborative Code Editor</h1>
            <div className="flex items-center space-x-4">
              <div className="flex items-center space-x-2">
                <AiOutlineUser className="text-blue-400" />
                <span className="text-sm text-gray-300">{user.name}</span>
              </div>
              <div className="flex items-center space-x-2 bg-gray-700 px-3 py-1 rounded-lg">
                <span className="text-sm text-gray-400">Room ID:</span>
                <span className="text-sm font-mono text-blue-300">{user.roomId || parms.roomId}</span>
                <button
                  onClick={copyRoomIdToClipboard}
                  className="ml-2 p-1 hover:bg-gray-600 rounded transition-colors"
                  title="Copy Room ID"
                >
                  {copied ? (
                    <AiOutlineCheck className="text-green-400 w-4 h-4" />
                  ) : (
                    <AiOutlineCopy className="text-gray-400 hover:text-white w-4 h-4" />
                  )}
                </button>
              </div>
            </div>
          </div>
          
          {/* Connected Users in Header */}
          <div className="flex items-center space-x-4">
            <div className="flex items-center space-x-2">
              <span className="text-sm text-gray-400">Connected:</span>
              <div className="flex items-center space-x-1">
                {(() => {
                  console.log("🎯 [DEBUG] Rendering connected users:", connectedUsers);
                  return connectedUsers.map((user) => (
                    <div key={user.id} className="flex items-center space-x-1 bg-gray-700 px-2 py-1 rounded-lg">
                      <div className="w-2 h-2 bg-green-400 rounded-full"></div>
                      <span className="text-xs text-gray-300">{user.name}</span>
                    </div>
                  ));
                })()}
              </div>
            </div>
            
            {/* Language Selector */}
            <select
              value={language}
              onChange={(e) => handleLanguageChange(e.target.value)}
              className="bg-gray-700 text-white px-3 py-2 rounded-lg border border-gray-600 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="javascript">JavaScript</option>
              <option value="python">Python</option>
              <option value="cpp">C++</option>
              <option value="java">Java</option>
              <option value="rust">Rust</option>
              <option value="go">Go</option>
            </select>
            
            {/* Submit Button */}
            <button
              onClick={handleSubmit}
              disabled={isLoading}
              className="flex items-center space-x-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-600 rounded-lg transition-colors"
            >
              {isLoading ? (
                <AiOutlineLoading3Quarters className="animate-spin" />
              ) : (
                <AiOutlineCode />
              )}
              <span>{currentButtonState}</span>
            </button>
            
            <button
              onClick={copyCodeToClipboard}
              className="flex items-center space-x-2 px-3 py-2 bg-gray-700 hover:bg-gray-600 rounded-lg transition-colors"
            >
              {codeCopied ? (
                <>
                  <AiOutlineCheck className="text-green-400" />
                  <span>Copied!</span>
                </>
              ) : (
                <>
                  <AiOutlineCopy />
                  <span>Copy Code</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      <div className="flex h-screen">
        {/* Main Content Area */}
        <div className="flex-1 flex flex-col">
          {/* Code Editor */}
          <div className="flex-1">
            <MonacoEditor
              height="100%"
              language={language}
              theme="vs-dark"
              value={code}
              onChange={handleCodeChange}
              onMount={handleEditorDidMount}
              options={{
                minimap: { enabled: false },
                fontSize: 14,
                wordWrap: "on",
                automaticLayout: true,
              }}
            />
          </div>

          {/* Input and Output Section */}
          <div className="h-48 bg-gray-800 border-t border-gray-700">
            <div className="grid grid-cols-2 h-full">
              {/* Input Section */}
              <div className="border-r border-gray-700 p-4">
                <h3 className="text-lg font-semibold mb-3 flex items-center space-x-2">
                  <AiOutlineConsoleSql className="text-green-400" />
                  <span>Input</span>
                </h3>
                <textarea
                  value={input}
                  onChange={handleInputChange}
                  placeholder="Enter input for your code..."
                  className="w-full h-full bg-gray-700 text-white p-3 rounded-lg border border-gray-600 focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
                />
              </div>

              {/* Output Section */}
              <div className="p-4">
                <h3 className="text-lg font-semibold mb-3">Output</h3>
                <div className="bg-gray-700 rounded-lg p-3 h-full overflow-y-auto">
                  {output.length > 0 ? (
                    <div className="space-y-1">
                      {output.map((line, index) => (
                        <div key={index} className="text-sm font-mono text-gray-300">
                          {line}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-gray-500 text-sm">No output yet</div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right Sidebar */}
        <div className="w-96 bg-gray-800 border-l border-gray-700 flex flex-col">
          {/* Video Call Section - Expanded */}
          <div className="h-2/3 p-4 border-b border-gray-700">
            <VideoCall
              roomId={user.roomId || parms.roomId || ''}
              userId={user.id}
              userName={user.name}
              socket={socket}
            />
          </div>

          {/* Chat Section */}
          <div className="h-1/3 p-4 flex flex-col">
            <Chat
              messages={chatMessages}
              onSendMessage={sendChatMessage}
              currentUserId={user.id}
            />
          </div>
        </div>
      </div>
    </div>
  );
};

export default CodeEditor;
