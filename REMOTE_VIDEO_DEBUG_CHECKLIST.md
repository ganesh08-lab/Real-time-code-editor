# Remote Video Display Debug Checklist

## Issue: Remote users not visible in video call conference

### Phase 1: Server Connectivity ✅
- [x] Redis server running (Docker)
- [x] WebSocket server running on port 5001
- [x] PeerJS server running on port 9001
- [ ] Frontend server accessible on port 5174
- [ ] All servers bound to 0.0.0.0 for network access

### Phase 2: WebSocket Signaling Debug
**Check these in browser console when joining a room:**

1. **Video Call Join Signaling**
   ```javascript
   // Should see in console:
   "🎥 [VIDEO_CALL] Sending video-call-join message"
   "🎥 [VIDEO_CALL] Received video-call-user-joined"
   ```

2. **User List Updates**
   ```javascript
   // Should see:
   "🎥 [VIDEO_CALL] Updated remote users list"
   "Remote users in room: [user1, user2, ...]"
   ```

3. **WebSocket Connection Health**
   ```javascript
   // Check WebSocket connection:
   console.log(ws.readyState); // Should be 1 (OPEN)
   ```

### Phase 3: PeerJS Connection Debug
**Check these for peer connection establishment:**

1. **Peer Creation**
   ```javascript
   // Should see:
   "🎥 [PEER] Peer created with ID: [peer-id]"
   "🎥 [PEER] Peer opened successfully"
   ```

2. **Outgoing Calls**
   ```javascript
   // When calling remote users:
   "🎥 [CALL] Calling peer: [remote-peer-id]"
   "🎥 [CALL] Call answered by: [remote-peer-id]"
   ```

3. **Incoming Calls**
   ```javascript
   // When receiving calls:
   "🎥 [CALL] Incoming call from: [remote-peer-id]"
   "🎥 [CALL] Answering call with local stream"
   ```

### Phase 4: Media Stream Debug
**Check local and remote stream handling:**

1. **Local Stream Setup**
   ```javascript
   // Should see:
   "🎥 [LOCAL] Local media stream obtained"
   "🎥 [LOCAL] Video tracks: X, Audio tracks: Y"
   ```

2. **Remote Stream Assignment**
   ```javascript
   // For each remote user:
   "🎥 [REMOTE_STREAM] Adding remote stream for peer: [peer-id]"
   "🎥 [REMOTE_STREAM] Stream details: {active: true, videoTracks: 1, audioTracks: 1}"
   "🎥 [VIDEO_ASSIGN] SUCCESS: Remote video playback started for [user-name]"
   ```

### Phase 5: Video Element Debug
**Check DOM video elements:**

1. **Video Element Creation**
   ```javascript
   // Check if video elements exist:
   document.querySelectorAll('video').length // Should match user count
   ```

2. **Stream Assignment**
   ```javascript
   // For each video element:
   videoElement.srcObject // Should not be null
   videoElement.videoWidth // Should be > 0 when loaded
   videoElement.videoHeight // Should be > 0 when loaded
   ```

### Phase 6: Network/Firewall Debug
**For multi-device testing:**

1. **IP Configuration**
   - [ ] Frontend uses IP from Globle.ts (not localhost)
   - [ ] PeerJS config uses correct IP address
   - [ ] WebSocket connection uses correct IP

2. **Firewall Rules**
   ```powershell
   # Run as Administrator:
   netsh advfirewall firewall add rule name="WebSocket Server" dir=in action=allow protocol=TCP localport=5001
   netsh advfirewall firewall add rule name="PeerJS Server" dir=in action=allow protocol=TCP localport=9001
   netsh advfirewall firewall add rule name="Frontend Server" dir=in action=allow protocol=TCP localport=5174
   ```

### Phase 7: STUN/TURN Server Debug
**For cross-network connections:**

1. **Current PeerJS Config**
   ```javascript
   // Check if STUN servers are configured in VideoCall.tsx
   const peer = new Peer(peerId, {
     host: IP_ADDRESS,
     port: 9001,
     path: '/myapp',
     config: {
       iceServers: [
         { urls: 'stun:stun.l.google.com:19302' }
       ]
     }
   });
   ```

## Quick Test Steps

### Step 1: Single Device Test
1. Open two browser tabs
2. Join same room with different user names
3. Check console logs for all phases above

### Step 2: Multi-Device Test
1. Ensure all servers running with 0.0.0.0 binding
2. Configure firewall rules
3. Test from different devices on same network
4. Check console logs on both devices

### Step 3: Debug Output Analysis
1. Compare console logs between working and non-working scenarios
2. Identify where the flow breaks (signaling, peer connection, or stream assignment)
3. Focus debugging on the failing phase

## Common Issues & Solutions

1. **No remote users in list**: WebSocket signaling issue
2. **Peer connection fails**: PeerJS server accessibility or STUN server needed
3. **Stream received but no video**: Video element assignment or autoplay policy
4. **Works locally but not across devices**: IP configuration or firewall blocking

## Next Steps
1. Run the application and follow this checklist
2. Identify which phase is failing
3. Focus debugging efforts on that specific area
4. Use the enhanced logging to pinpoint exact failure points
