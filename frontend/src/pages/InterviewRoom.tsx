import { useState, useEffect, useRef } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Shield,
  Video,
  Mic,
  MicOff,
  VideoOff,
  Phone,
  FileText,
  Lock,
  Radio,
  ChevronLeft,
  Maximize2,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { authFetch } from '@/utils/authFetch';
import { io, Socket } from 'socket.io-client';

const ICE_SERVERS = {
  iceServers: [
    {
      urls: 'stun:stun.l.google.com:19302',
    },
  ],
};

export default function InterviewRoom() {
  const navigate = useNavigate();
  const { id } = useParams();
  const [isMuted, setIsMuted] = useState(false);
  const [isVideoOff, setIsVideoOff] = useState(false);
  const [micEnabled, setMicEnabled] = useState(true);
  const [micLevel, setMicLevel] = useState(0);
  const [streamReady, setStreamReady] = useState(false);
  const [transcripts, setTranscripts] = useState<Array<{ speaker: string; text: string }>>([]);;
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const socketRef = useRef<Socket | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const isCallerRef = useRef(false);
  const localStreamRef = useRef<MediaStream | null>(null);
  const privateKeyRef = useRef<CryptoKey | null>(null);
  const aesKeyRef = useRef<ArrayBuffer | null>(null);
  const pendingSecureMessagesRef = useRef<any[]>([]);
  const myPublicKeyBase64Ref = useRef<string | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const animationFrameRef = useRef<number | null>(null);

  const roomId = id;

  // Load transcripts that already exist for this interview (for rejoin support)
  const loadExistingTranscripts = async (interviewId: string) => {
    try {
      const res = await authFetch(`${import.meta.env.VITE_GATEWAY_URL}/api/transcripts/${interviewId}`);
      if (res.ok) {
        const data = await res.json();
        if (data.length > 0) {
          setTranscripts(data.map((t: any) => ({ speaker: t.speaker, text: t.text })));
        }
      }
    } catch {
      // fail silently — real-time will still work
    }
  };

  // Validate and authorize interview access
  useEffect(() => {
    const verifyInterviewAccess = async () => {
      if (!roomId) {
        console.error('No interview ID found in URL');
        const userRole = localStorage.getItem('userRole');
        navigate(userRole === 'interviewer' ? '/interviewer' : '/applicant');
        return;
      }

      try {
        const response = await authFetch(`${import.meta.env.VITE_GATEWAY_URL}/api/interviews/${roomId}`);

        if (response.status === 403 || response.status === 404) {
          console.error('Access denied or interview not found');
          const userRole = localStorage.getItem('userRole');
          navigate(userRole === 'interviewer' ? '/interviewer' : '/applicant');
          return;
        }

        if (response.ok) {
          const interviewData = await response.json();
          // Load any existing transcripts (e.g. on rejoin)
          loadExistingTranscripts(roomId);
          const userRole = localStorage.getItem('userRole');

          // If interview is already ended, redirect away
          if (interviewData.status === 'completed' || interviewData.status === 'cancelled') {
            const { toast } = await import('sonner');
            toast.error('This interview has already ended.');
            navigate(userRole === 'interviewer' ? '/interviewer' : '/applicant');
            return;
          }

          // Interviewers cannot enter a room they haven't accepted yet
          if (userRole === 'interviewer' && interviewData.status === 'pending') {
            const { toast } = await import('sonner');
            toast.error('You must accept this interview before joining.');
            navigate('/interviewer');
            return;
          }
        }
      } catch (error) {
        console.error('Error verifying interview access:', error);
        const userRole = localStorage.getItem('userRole');
        navigate(userRole === 'interviewer' ? '/interviewer' : '/applicant');
      }
    };

    verifyInterviewAccess();
  }, [roomId, navigate]);

  // Handle mic enable/disable
  useEffect(() => {
    if (localStreamRef.current) {
      const audioTrack = localStreamRef.current.getAudioTracks()[0];
      if (audioTrack) {
        audioTrack.enabled = micEnabled;
      }
    }
  }, [micEnabled]);

  // Handle video enable/disable
  useEffect(() => {
    if (localStreamRef.current) {
      const videoTrack = localStreamRef.current.getVideoTracks()[0];
      if (videoTrack) {
        videoTrack.enabled = !isVideoOff;
      }
    }
  }, [isVideoOff]);

  // Audio activity monitoring
  useEffect(() => {
    if (!localStreamRef.current) return;

    try {
      // Create audio context and analyser
      const audioContext = new AudioContext();
      const analyser = audioContext.createAnalyser();
      analyser.fftSize = 256;

      const audioSource = audioContext.createMediaStreamSource(localStreamRef.current);
      audioSource.connect(analyser);

      audioContextRef.current = audioContext;
      analyserRef.current = analyser;

      const dataArray = new Uint8Array(analyser.frequencyBinCount);

      const updateMicLevel = () => {
        if (!analyserRef.current) return;

        analyserRef.current.getByteFrequencyData(dataArray);
        const average = dataArray.reduce((a, b) => a + b, 0) / dataArray.length;
        const level = Math.min(100, Math.round((average / 255) * 100));
        setMicLevel(level);

        animationFrameRef.current = requestAnimationFrame(updateMicLevel);
      };

      updateMicLevel();
    } catch (error) {
      console.error('Error setting up audio monitoring:', error);
    }

    // Cleanup
    return () => {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
      if (audioContextRef.current) {
        audioContextRef.current.close();
      }
    };
  }, [streamReady]);

  // Continuous automatic transcription using Native Web Speech API
  useEffect(() => {
    if (!id) return;
    if (!micEnabled) return; // Only run when mic is active

    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      console.warn('SpeechRecognition API not supported in this browser.');
      return;
    }

    let isActive = true;
    let isSending = false;    // GUARD: prevents duplicate sends
    let lastSentText = '';    // GUARD: deduplication by text content

    const recognition = new SpeechRecognition();
    recognition.continuous = true;
    recognition.interimResults = false; // Only fire on final results
    recognition.lang = 'en-US';
    recognition.maxAlternatives = 1;

    recognition.onresult = async (event: any) => {
      if (!isActive || isSending) return;

      // Only process the LAST result
      const resultIndex = event.results.length - 1;
      const result = event.results[resultIndex];
      if (!result.isFinal) return; // Belt-and-suspenders final check

      const text = result[0].transcript.trim();
      if (!text || text.length < 3) return;
      if (text === lastSentText) return; // Dedup by content

      isSending = true;
      lastSentText = text;

      try {
        const userRole = localStorage.getItem('userRole') || 'applicant';
        const response = await authFetch(
          `${import.meta.env.VITE_GATEWAY_URL}/api/transcripts`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ interviewId: id, text })
          }
        );

        if (response.ok) {
          const data = await response.json();
          if (data.text) {
            setTranscripts((prev) => {
              // Client-side final dedup: skip if last entry is identical
              const last = prev[prev.length - 1];
              if (last && last.text === data.text && last.speaker === userRole) return prev;
              return [...prev, { speaker: userRole, text: data.text }];
            });
          }
        }
      } catch (error) {
        console.error('Error saving transcript:', error);
      } finally {
        // Release send lock after 1s cooldown
        setTimeout(() => { isSending = false; }, 1000);
      }
    };

    recognition.onerror = (event: any) => {
      if (event.error === 'no-speech') return; // Normal silence
      console.error('Speech recognition error:', event.error);
    };

    recognition.onend = () => {
      if (isActive) {
        setTimeout(() => {
          if (isActive) {
            try { recognition.start(); } catch (e) { /* already started */ }
          }
        }, 300);
      }
    };

    try {
      recognition.start();
    } catch (e) {
      console.error('Could not start speech recognition:', e);
    }

    return () => {
      isActive = false;
      try { recognition.stop(); } catch { /* ignore */ }
    };
  }, [id, micEnabled]);

  // Helper to get Firebase token
  const getFirebaseToken = async () => {
    const { auth } = await import('@/firebase');
    const user = auth.currentUser;
    if (user) {
      return await user.getIdToken();
    }
    return '';
  };

  // Complete the interview (interviewer only) — navigation is handled by socket event
  const handleCompleteInterview = async () => {
    if (!id) return;
    try {
      const response = await authFetch(`${import.meta.env.VITE_GATEWAY_URL}/api/interviews/${id}/complete`, {
        method: 'PUT'
      });
      if (!response.ok) {
        const { toast } = await import('sonner');
        toast.error('Failed to complete interview');
        return;
      }
      // Navigation is handled by 'interview-completed' socket event (fires on both sides).
      // Fallback: if socket event doesn't arrive within 3 seconds, navigate directly.
      setTimeout(() => {
        navigate(`/report/${id}`);
      }, 3000);
    } catch (err) {
      console.error('Error completing interview:', err);
    }
  };

  // AES-GCM encryption helper
  const encryptMessage = async (text: string): Promise<{ iv: string; cipherText: string }> => {
    if (!aesKeyRef.current) {
      throw new Error('AES key not derived yet');
    }

    // Import AES key from aesKeyRef
    const aesKey = await window.crypto.subtle.importKey(
      'raw',
      aesKeyRef.current,
      { name: 'AES-GCM' },
      false,
      ['encrypt', 'decrypt']
    );

    // Generate random IV (12 bytes)
    const iv = window.crypto.getRandomValues(new Uint8Array(12));

    // Encrypt using AES-GCM
    const encoder = new TextEncoder();
    const data = encoder.encode(text);
    const cipherBuffer = await window.crypto.subtle.encrypt(
      { name: 'AES-GCM', iv },
      aesKey,
      data
    );

    // Return as base64 strings
    return {
      iv: btoa(String.fromCharCode(...iv)),
      cipherText: btoa(String.fromCharCode(...new Uint8Array(cipherBuffer))),
    };
  };

  // AES-GCM decryption helper
  const decryptMessage = async (ivBase64: string, cipherTextBase64: string): Promise<string> => {
    if (!aesKeyRef.current) {
      throw new Error('AES key not derived yet');
    }

    // Import AES key
    const aesKey = await window.crypto.subtle.importKey(
      'raw',
      aesKeyRef.current,
      { name: 'AES-GCM' },
      false,
      ['encrypt', 'decrypt']
    );

    // Decode base64
    const iv = Uint8Array.from(atob(ivBase64), c => c.charCodeAt(0));
    const cipherText = Uint8Array.from(atob(cipherTextBase64), c => c.charCodeAt(0));

    // Decrypt AES-GCM
    const decryptedBuffer = await window.crypto.subtle.decrypt(
      { name: 'AES-GCM', iv },
      aesKey,
      cipherText
    );

    // Return plaintext string
    const decoder = new TextDecoder();
    return decoder.decode(decryptedBuffer);
  };

  useEffect(() => {
    const initializeWebRTC = async () => {
      try {
        // Generate ECDH keypair
        const keyPair = await window.crypto.subtle.generateKey(
          {
            name: 'ECDH',
            namedCurve: 'P-256',
          },
          true,
          ['deriveKey', 'deriveBits']
        );

        privateKeyRef.current = keyPair.privateKey;
        const publicKey = keyPair.publicKey;

        console.log('Generated ECDH keypair');

        // Export public key as base64
        const exportedPublicKey = await window.crypto.subtle.exportKey('spki', publicKey);
        const publicKeyBase64 = btoa(String.fromCharCode(...new Uint8Array(exportedPublicKey)));

        // Store local public key
        myPublicKeyBase64Ref.current = publicKeyBase64;

        const stream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true
          }
        });

        localStreamRef.current = stream;
        (window as any).localStream = stream;
        setStreamReady(true); // Trigger audio monitoring useEffect

        // Log audio tracks for debugging
        console.log("Local stream audio tracks:", stream.getAudioTracks());

        // Assign stream to local video element
        if (localVideoRef.current) {
          localVideoRef.current.srcObject = stream;
          const playPromise = localVideoRef.current.play();
          if (playPromise !== undefined) {
            playPromise.catch((e) => { console.error('Local video play error:', e) });
          }
        }

        console.log('Local media stream started');

        // Initialize peer connection ONLY ONCE
        pcRef.current = new RTCPeerConnection({
          iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
        });

        console.log('Peer connection created');

        // Add local tracks AFTER pc is created
        stream.getTracks().forEach((track) => {
          pcRef.current!.addTrack(track, stream);
        });

        console.log('Added local tracks to peer connection');

        // Handle remote track
        pcRef.current.ontrack = (event) => {
          console.log('Remote stream received');

          const remoteStream = event.streams[0];

          if (remoteVideoRef.current) {
            remoteVideoRef.current.srcObject = remoteStream;
            remoteVideoRef.current.muted = false;
            remoteVideoRef.current.autoplay = true;
            remoteVideoRef.current.playsInline = true;

            const playPromise = remoteVideoRef.current.play();
            if (playPromise !== undefined) {
              playPromise.catch(() => { });
            }
          }
        };

        // Handle ICE candidates
        pcRef.current.onicecandidate = (event) => {
          if (event.candidate && socketRef.current) {
            console.log('Sending ICE candidate');
            socketRef.current.emit('ice-candidate', {
              candidate: event.candidate,
              roomId: roomId,
            });
          }
        };

        // Initialize socket ONLY ONCE
        socketRef.current = io(import.meta.env.VITE_SIGNALING_URL);

        socketRef.current.on('connect', () => {
          console.log('Connected to signaling server:', socketRef.current!.id);

          // Join room
          socketRef.current!.emit('join-room', roomId);
          console.log('Emitted join-room event for room:', roomId);

          // Send public key
          socketRef.current!.emit('public-key', publicKeyBase64, roomId);
          console.log('Sent public key');
        });

        // Register ALL socket listeners BEFORE any offer is created

        // Listen for public keys from both peers
        socketRef.current.on('public-keys', async (keys: Record<string, string>) => {
          console.log('Received public-keys');

          const myKey = myPublicKeyBase64Ref.current;
          const peerKey = Object.values(keys).find(k => k !== myKey);

          if (!peerKey) {
            console.error('Could not find peer public key');
            return;
          }

          console.log('Received peer public key');

          try {
            // Import peer public key
            const peerPublicKeyBuffer = Uint8Array.from(atob(peerKey), c => c.charCodeAt(0));
            const peerPublicKey = await window.crypto.subtle.importKey(
              'spki',
              peerPublicKeyBuffer,
              {
                name: 'ECDH',
                namedCurve: 'P-256',
              },
              true,
              []
            );

            // Derive shared secret
            const sharedSecret = await window.crypto.subtle.deriveBits(
              {
                name: 'ECDH',
                public: peerPublicKey,
              },
              privateKeyRef.current!,
              256
            );

            // Hash shared secret using SHA-256
            const aesKey = await window.crypto.subtle.digest('SHA-256', sharedSecret);
            aesKeyRef.current = aesKey;

            console.log('AES session key derived');

            // Process any queued secure messages
            for (const msg of pendingSecureMessagesRef.current) {
              try {
                const decrypted = await decryptMessage(msg.iv, msg.cipherText);
                console.log('Decrypted queued secure message:', decrypted);
              } catch (error) {
                console.error('Failed to decrypt queued message:', error);
              }
            }
            pendingSecureMessagesRef.current = [];

            // Test encryption/decryption
            try {
              const test = await encryptMessage('hello');
              const result = await decryptMessage(test.iv, test.cipherText);
              console.log('AES test decrypted:', result);
            } catch (error) {
              console.error('AES test failed:', error);
            }

            // Send encrypted message test
            try {
              const encrypted = await encryptMessage('secure hello');
              socketRef.current?.emit('secure-message', encrypted, roomId);
              console.log('Sent encrypted message');
            } catch (error) {
              console.error('Failed to send encrypted message:', error);
            }
          } catch (error) {
            console.error('Error deriving AES key:', error);
          }
        });

        // Listen for encrypted messages
        socketRef.current.on('secure-message', async (payload: { iv: string; cipherText: string }) => {
          if (!aesKeyRef.current) {
            console.log('AES not ready yet, queueing secure message');
            pendingSecureMessagesRef.current.push(payload);
            return;
          }

          try {
            const decrypted = await decryptMessage(payload.iv, payload.cipherText);
            console.log('Decrypted secure message:', decrypted);
          } catch (error) {
            console.error('Failed to decrypt message:', error);
          }
        });

        // Listen for ready - create offer (only first peer by socket ID)
        socketRef.current.on('ready', async (data: { socketIds: string[] }) => {
          console.log('Room is ready', data);

          // Determine caller by socket ID - lexicographically first socket becomes caller
          const mySocketId = socketRef.current!.id;
          const sortedIds = [...data.socketIds].sort();
          const shouldCreateOffer = sortedIds[0] === mySocketId;

          console.log(`My socket ID: ${mySocketId}, Sorted IDs: ${sortedIds}, Should create offer: ${shouldCreateOffer}`);

          if (shouldCreateOffer && !isCallerRef.current) {
            isCallerRef.current = true;
            console.log('I am the caller');

            // Create offer
            if (pcRef.current) {
              try {
                const offer = await pcRef.current.createOffer();
                await pcRef.current.setLocalDescription(offer);

                console.log('Created and set local offer');

                socketRef.current!.emit('offer', {
                  sdp: offer,
                  roomId: roomId,
                });

                console.log('Sent offer to peer');
              } catch (error) {
                console.error('Error creating offer:', error);
              }
            }
          } else {
            console.log('I am the callee, waiting for offer');
          }
        });

        // Listen for offer - create answer
        socketRef.current.on('offer', async (data: { sdp: RTCSessionDescriptionInit; roomId: string }) => {
          console.log('Received offer');

          if (pcRef.current) {
            try {
              await pcRef.current.setRemoteDescription(new RTCSessionDescription(data.sdp));

              const answer = await pcRef.current.createAnswer();
              await pcRef.current.setLocalDescription(answer);

              console.log('Created answer');

              socketRef.current!.emit('answer', {
                sdp: answer,
                roomId: roomId,
              });

              console.log('Sent answer to peer');
            } catch (error) {
              console.error('Error handling offer:', error);
            }
          }
        });

        // Listen for answer
        socketRef.current.on('answer', async (data: { sdp: RTCSessionDescriptionInit; roomId: string }) => {
          console.log('Received answer');

          if (pcRef.current) {
            // Guard against duplicate answers
            if (pcRef.current.remoteDescription) {
              console.log('Remote description already set — ignoring duplicate answer');
              return;
            }

            try {
              await pcRef.current.setRemoteDescription(new RTCSessionDescription(data.sdp));
              console.log('Set remote description from answer');
            } catch (error) {
              console.error('Error handling answer:', error);
            }
          }
        });

        // Listen for ICE candidates
        socketRef.current.on('ice-candidate', async (data: { candidate: RTCIceCandidateInit; roomId: string }) => {
          console.log('Received ICE candidate');

          if (pcRef.current) {
            try {
              await pcRef.current.addIceCandidate(new RTCIceCandidate(data.candidate));
              console.log('Added ICE candidate');
            } catch (error) {
              console.error('Error adding ICE candidate:', error);
            }
          }
        });

        // Listen for interview-completed event (fired by gateway via signaling server)
        // Both the interviewer AND the applicant will receive this and navigate away
        socketRef.current.on('interview-completed', async ({ interviewId }: { interviewId: string }) => {
          console.log('[Socket] Interview completed — closing room');

          // Stop all media
          if (localStreamRef.current) {
            localStreamRef.current.getTracks().forEach(track => track.stop());
          }
          if (pcRef.current) {
            pcRef.current.close();
          }
          if (socketRef.current) {
            socketRef.current.disconnect();
          }

          const { toast } = await import('sonner');
          toast.success('Interview completed!');

          const userRole = localStorage.getItem('userRole');
          if (userRole === 'interviewer') {
            navigate(`/report/${interviewId}`);
          } else {
            toast.info('Your interview report is being generated...');
            navigate('/applicant');
          }
        });

        socketRef.current.on('disconnect', () => {
          console.log('Disconnected from signaling server');
        });

      } catch (error) {
        console.error('Error initializing WebRTC:', error);
      }
    };

    initializeWebRTC();

    // Cleanup on unmount
    return () => {
      // Stop media tracks
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((track) => {
          track.stop();
        });
        console.log('Local media stream stopped');
      }

      // Close peer connection
      if (pcRef.current) {
        pcRef.current.close();
        console.log('Peer connection closed');
      }

      // Disconnect socket
      if (socketRef.current) {
        socketRef.current.disconnect();
        console.log('Socket disconnected');
      }
    };
  }, []);

  return (
    <div className="flex h-screen flex-col bg-background">
      {/* Header */}
      <header className="flex h-14 items-center justify-between border-b bg-card px-4">
        <div className="flex items-center gap-3">
          <Button asChild variant="ghost" size="icon">
            <Link to="/applicant">
              <ChevronLeft className="h-5 w-5" />
            </Link>
          </Button>
          <Shield className="h-6 w-6 text-primary" />
          <span className="font-semibold">SecureAI Interview Room</span>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="outline" className="gap-1.5 bg-success/10 text-success border-success/20">
            <Lock className="h-3 w-3" />
            Encrypted
          </Badge>
          <Badge variant="outline" className="gap-1.5 bg-destructive/10 text-destructive border-destructive/20 animate-pulse-soft">
            <Radio className="h-3 w-3" />
            Recording
          </Badge>
        </div>
      </header>

      {/* Main Content */}
      <div className="flex flex-1 overflow-hidden">
        {/* Video Section */}
        <div className="flex flex-1 flex-col">
          {/* Video Grid */}
          <div className="flex-1 grid grid-cols-2 gap-4 p-4 bg-muted/30">
            {/* Interviewer Video */}
            <div className="relative rounded-2xl bg-primary/5 border overflow-hidden flex flex-col">
              {/* Status Badges */}
              <div className="absolute top-4 left-4 flex gap-2 z-10">
                <Badge variant="outline" className="gap-1.5 bg-success/10 text-success border-success/20 text-xs">
                  <Lock className="h-3 w-3" />
                  Encrypted
                </Badge>
                <Badge variant="outline" className="gap-1.5 bg-primary/10 text-primary border-primary/20 text-xs">
                  <Radio className="h-3 w-3" />
                  Connected
                </Badge>
              </div>
              <video
                ref={remoteVideoRef}
                autoPlay
                playsInline
                className="w-full h-full object-cover"
              />
              <div className="absolute bottom-4 left-4 flex items-center gap-2">
                <Badge variant="secondary" className="text-xs">Interviewer</Badge>
              </div>
              <Button variant="ghost" size="icon" className="absolute top-4 right-4">
                <Maximize2 className="h-4 w-4" />
              </Button>
            </div>

            {/* Candidate Video */}
            <div className="relative rounded-2xl bg-accent/5 border overflow-hidden flex flex-col">
              {/* Status Badges */}
              <div className="absolute top-4 left-4 flex gap-2 z-10">
                <Badge variant="outline" className="gap-1.5 bg-success/10 text-success border-success/20 text-xs">
                  <Lock className="h-3 w-3" />
                  Encrypted
                </Badge>
                <Badge variant="outline" className="gap-1.5 bg-primary/10 text-primary border-primary/20 text-xs">
                  <Radio className="h-3 w-3" />
                  Connected
                </Badge>
              </div>
              <video
                ref={localVideoRef}
                autoPlay
                playsInline
                muted
                className="w-full h-full object-cover"
              />
              <div className="absolute bottom-4 left-4 flex items-center gap-2">
                <Badge variant="secondary" className="text-xs">You</Badge>
              </div>
              <Button variant="ghost" size="icon" className="absolute top-4 right-4">
                <Maximize2 className="h-4 w-4" />
              </Button>
            </div>
          </div>

          {/* Controls */}
          <div className="flex h-20 items-center justify-center gap-4 border-t bg-card px-4">
            <Button
              variant={!micEnabled ? 'destructive' : 'secondary'}
              size="lg"
              className="rounded-full h-14 w-14"
              onClick={() => setMicEnabled(!micEnabled)}
            >
              {!micEnabled ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
            </Button>
            <Button
              variant={isVideoOff ? 'destructive' : 'secondary'}
              size="lg"
              className="rounded-full h-14 w-14"
              onClick={() => setIsVideoOff(!isVideoOff)}
            >
              {isVideoOff ? <VideoOff className="h-5 w-5" /> : <Video className="h-5 w-5" />}
            </Button>
            <Button
              variant="destructive"
              size="lg"
              className="gap-2"
              onClick={() => {
                const userRole = localStorage.getItem('userRole');
                navigate(userRole === 'interviewer' ? '/interviewer' : userRole === 'applicant' ? '/applicant' : '/');
              }}
            >
              <Phone className="h-5 w-5 mr-2" />
              Leave
            </Button>
            {/* Complete Interview button — interviewer only */}
            {localStorage.getItem('userRole') === 'interviewer' && (
              <Button
                variant="default"
                size="lg"
                className="gap-2 bg-green-600 hover:bg-green-700 text-white"
                onClick={handleCompleteInterview}
              >
                <FileText className="h-5 w-5" />
                Complete Interview
              </Button>
            )}
            <div className="ml-2 text-xs text-muted-foreground">
              Mic: {micLevel}
            </div>
          </div>
        </div>

        {/* Side Panel - Live Transcript */}
        <div className="w-96 flex flex-col border-l bg-card">
          {/* Header */}
          <div className="flex items-center gap-2 border-b px-4 py-3">
            <FileText className="h-4 w-4 text-primary" />
            <h2 className="font-semibold">Live Transcript</h2>
          </div>

          {/* Transcript Content */}
          <div className="flex-1 overflow-auto p-4">
            {transcripts.length > 0 ? (
              <div className="space-y-4">
                {transcripts.map((transcript, index) => (
                  <div key={index} className="space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-primary">
                        {transcript.speaker}
                      </span>
                    </div>
                    <p className="text-sm text-muted-foreground">
                      {transcript.text}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground text-center">
                No transcript yet
              </p>
            )}
          </div>
        </div>
      </div>
    </div >
  );
}
