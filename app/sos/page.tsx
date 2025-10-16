'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { getBrowserSupabase } from '@/lib/supabase';
import { useEmergencyWebSocket } from '@/lib/websocket';

type OrgType = 'police' | 'fire' | 'hospital' | 'ngo';
type EmergencyType = 'medical' | 'fire' | 'police' | 'rescue' | 'other';
type Priority = 'low' | 'medium' | 'high' | 'critical';

interface Classification {
  priority: Priority;
  confidence: number;
  estimatedResponseTime: number;
  suggestedAgencies: string[];
}

export default function SOSDashboardPage() {
  const [coords, setCoords] = useState<{ lng: number; lat: number } | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [user, setUser] = useState<any>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [emergencyType, setEmergencyType] = useState<EmergencyType>('medical');
  const [orgFilter, setOrgFilter] = useState<OrgType | ''>('');
  const [sending, setSending] = useState(false);
  const [sosId, setSosId] = useState<string | null>(null);
  const [status, setStatus] = useState<{ status: string; priority: string } | null>(null);
  const [notifications, setNotifications] = useState<{ id: string; org_id: string; name: string; distance_m: number; notified_at: string }[]>([]);
  const [claim, setClaim] = useState<{ org_id: string; claimed_at: string } | null>(null);
  const [routes, setRoutes] = useState<{ id: string; eta_minutes: number }[]>([]);
  const [classification, setClassification] = useState<Classification | null>(null);
  const [chatMessages, setChatMessages] = useState<{ senderName: string; message: string; timestamp: string }[]>([]);
  const [newChatMessage, setNewChatMessage] = useState('');
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [voiceRecording, setVoiceRecording] = useState<Blob | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  
  const supabase = useMemo(() => getBrowserSupabase(), []);
  const websocket = useEmergencyWebSocket();
  const subsReady = useRef(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);

  // Check authentication and pre-fill form
  useEffect(() => {
    const checkAuth = async () => {
      try {
        const token = document.cookie
          .split('; ')
          .find(row => row.startsWith('auth-token='))
          ?.split('=')[1];

        if (token) {
          const response = await fetch('/api/auth/me', {
            headers: {
              'Authorization': `Bearer ${token}`
            }
          });

          const data = await response.json();

          if (data.success) {
            setUser(data.data.user);
            // Pre-fill form with user data
            setName(data.data.user.name || '');
            setPhone(data.data.user.phone || '');
          }
        }
      } catch (error) {
        console.error('Auth check failed:', error);
      } finally {
        setAuthLoading(false);
      }
    };

    checkAuth();
  }, []);

  useEffect(() => {
    if (!('geolocation' in navigator)) return;
    navigator.geolocation.getCurrentPosition((pos) => {
      setCoords({ lng: pos.coords.longitude, lat: pos.coords.latitude });
    }, () => {}, { enableHighAccuracy: true, timeout: 5000 });
  }, []);

  // Voice recording functions
  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      
      const chunks: BlobPart[] = [];
      mediaRecorder.ondataavailable = (event) => {
        chunks.push(event.data);
      };
      
      mediaRecorder.onstop = () => {
        const blob = new Blob(chunks, { type: 'audio/wav' });
        setVoiceRecording(blob);
        stream.getTracks().forEach(track => track.stop());
      };
      
      mediaRecorder.start();
      setIsRecording(true);
    } catch (error) {
      console.error('Error starting recording:', error);
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
    }
  };

  const uploadFile = async (file: File, type: 'photo' | 'voice'): Promise<string | null> => {
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('type', type);
      
      const response = await fetch('/api/upload', {
        method: 'POST',
        body: formData,
      });
      
      const result = await response.json();
      return result.success ? result.url : null;
    } catch (error) {
      console.error('Upload error:', error);
      return null;
    }
  };

  const submitSOS = async () => {
    if (!coords) return;
    setSending(true);
    try {
      // Upload files if present
      let photoUrl = null;
      let voiceNoteUrl = null;
      
      if (photoFile) {
        photoUrl = await uploadFile(photoFile, 'photo');
      }
      
      if (voiceRecording) {
        const voiceFile = new File([voiceRecording], 'voice-note.wav', { type: 'audio/wav' });
        voiceNoteUrl = await uploadFile(voiceFile, 'voice');
      }

      const res = await fetch('/api/sos/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name || undefined,
          phone: phone || undefined,
          emergencyType,
          message: message || undefined,
          location: coords,
          preferredOrgs: orgFilter || undefined,
          photoUrl,
          voiceNoteUrl,
        })
      });
      const json = await res.json();
      if (json.success) {
        setSosId(json.data.sosId);
        setNotifications(json.data.notified || []);
        setClassification(json.data.classification || null);
      } else {
        alert(json.error || 'Failed to create SOS');
      }
    } finally {
      setSending(false);
    }
  };

  // Enhanced real-time subscriptions with WebSocket
  useEffect(() => {
    if (!sosId || subsReady.current) return;
    subsReady.current = true;

    // Subscribe to SOS-specific updates
    websocket.subscribeToSOS(sosId, (message) => {
      switch (message.type) {
        case 'sos_updated':
          setStatus(message.data);
          break;
        case 'sos_claimed':
          setClaim(message.data);
          break;
        case 'route_update':
          setRoutes((prev) => [message.data, ...prev]);
          break;
        case 'chat_message':
          setChatMessages((prev) => [message.data, ...prev]);
          break;
      }
    });

    // Load initial chat messages
    const loadChatMessages = async () => {
      try {
        const response = await fetch(`/api/sos/chat?sosId=${sosId}`);
        const result = await response.json();
        if (result.success) {
          setChatMessages(result.data || []);
        }
      } catch (error) {
        console.error('Failed to load chat messages:', error);
      }
    };
    loadChatMessages();

    return () => {
      websocket.unsubscribe(`sos_${sosId}`);
      subsReady.current = false;
    };
  }, [sosId, websocket]);

  // Periodic status fetch fallback
  useEffect(() => {
    let timer: any;
    if (sosId) {
      const poll = async () => {
        const res = await fetch(`/api/sos/status?sosId=${sosId}`);
        const json = await res.json();
        if (json.success && json.data) {
          setStatus(json.data.request);
          setClaim(json.data.claim);
          setRoutes(json.data.routes || []);
        }
      };
      poll();
      timer = setInterval(poll, 10000);
    }
    return () => timer && clearInterval(timer);
  }, [sosId]);

  const getPriorityColor = (priority: Priority) => {
    switch (priority) {
      case 'critical': return 'bg-red-600 text-white';
      case 'high': return 'bg-orange-500 text-white';
      case 'medium': return 'bg-yellow-500 text-black';
      case 'low': return 'bg-green-500 text-white';
      default: return 'bg-gray-500 text-white';
    }
  };

  const sendChatMessage = async () => {
    if (!newChatMessage.trim() || !sosId) return;
    
    try {
      await websocket.sendChatMessage(sosId, 'citizen', newChatMessage, name || 'Citizen');
      setNewChatMessage('');
    } catch (error) {
      console.error('Failed to send chat message:', error);
    }
  };

  if (authLoading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
          <p className="mt-4 text-slate-600">Loading SOS Dashboard...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto p-6 space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold text-gray-900">🚨 Emergency SOS Dashboard</h1>
        <div className="text-sm text-gray-600">
          Location: {coords ? `${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)}` : 'fetching...'}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* SOS Form */}
        <div className="bg-white rounded-lg shadow-lg p-6 space-y-4">
          <h2 className="text-xl font-semibold text-gray-800">Emergency Details</h2>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Name</label>
              <input 
                value={name} 
                onChange={(e) => setName(e.target.value)} 
                className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-blue-500 focus:border-transparent" 
                placeholder="Your name (optional)" 
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Phone</label>
              <input 
                value={phone} 
                onChange={(e) => setPhone(e.target.value)} 
                className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-blue-500 focus:border-transparent" 
                placeholder="Your phone (optional)" 
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Emergency Type</label>
              <select 
                value={emergencyType} 
                onChange={(e) => setEmergencyType(e.target.value as EmergencyType)} 
                className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              >
                <option value="medical">🏥 Medical Emergency</option>
                <option value="fire">🔥 Fire Emergency</option>
                <option value="police">👮 Police Emergency</option>
                <option value="rescue">🚁 Rescue Emergency</option>
                <option value="other">⚠️ Other Emergency</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Preferred Organization</label>
              <select 
                value={orgFilter} 
                onChange={(e) => setOrgFilter(e.target.value as OrgType | '')} 
                className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              >
                <option value="">Any Available</option>
                <option value="hospital">🏥 Hospital</option>
                <option value="fire">🔥 Fire Department</option>
                <option value="police">👮 Police</option>
                <option value="ngo">🤝 NGO/Rescue</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Emergency Description</label>
            <textarea 
              value={message} 
              onChange={(e) => setMessage(e.target.value)} 
              className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-blue-500 focus:border-transparent" 
              rows={3} 
              placeholder="Describe the emergency situation in detail..." 
            />
          </div>

          {/* Media Upload Section */}
          <div className="space-y-3">
            <label className="block text-sm font-medium text-gray-700">Attach Media (Optional)</label>
            
            {/* Photo Upload */}
            <div className="flex items-center space-x-3">
              <input
                type="file"
                accept="image/*"
                onChange={(e) => setPhotoFile(e.target.files?.[0] || null)}
                className="hidden"
                id="photo-upload"
              />
              <label
                htmlFor="photo-upload"
                className="flex items-center px-3 py-2 bg-blue-100 text-blue-700 rounded-lg cursor-pointer hover:bg-blue-200 transition-colors"
              >
                📷 Add Photo
              </label>
              {photoFile && (
                <span className="text-sm text-green-600">✓ {photoFile.name}</span>
              )}
            </div>

            {/* Voice Recording */}
            <div className="flex items-center space-x-3">
              {!isRecording ? (
                <button
                  onClick={startRecording}
                  className="flex items-center px-3 py-2 bg-green-100 text-green-700 rounded-lg hover:bg-green-200 transition-colors"
                >
                  🎤 Record Voice Note
                </button>
              ) : (
                <button
                  onClick={stopRecording}
                  className="flex items-center px-3 py-2 bg-red-100 text-red-700 rounded-lg hover:bg-red-200 transition-colors"
                >
                  ⏹️ Stop Recording
                </button>
              )}
              {voiceRecording && !isRecording && (
                <span className="text-sm text-green-600">✓ Voice note recorded</span>
              )}
            </div>
          </div>

          <button 
            disabled={!coords || sending} 
            onClick={submitSOS} 
            className="w-full px-6 py-3 bg-red-600 text-white font-semibold rounded-lg hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {sending ? '🚨 Sending Emergency Alert...' : '🚨 Send Emergency SOS'}
          </button>
        </div>

        {/* AI Classification Display */}
        {classification && (
          <div className="bg-white rounded-lg shadow-lg p-6 space-y-4">
            <h2 className="text-xl font-semibold text-gray-800">🤖 AI Analysis</h2>
            
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-gray-700">Priority Level:</span>
                <span className={`px-3 py-1 rounded-full text-sm font-semibold ${getPriorityColor(classification.priority || 'medium')}`}>
                  {(classification.priority || 'medium').toUpperCase()}
                </span>
              </div>
              
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-gray-700">Confidence:</span>
                <div className="flex items-center space-x-2">
                  <div className="w-20 bg-gray-200 rounded-full h-2">
                    <div 
                      className="bg-blue-600 h-2 rounded-full" 
                      style={{ width: `${classification.confidence * 100}%` }}
                    ></div>
                  </div>
                  <span className="text-sm text-gray-600">{(classification.confidence * 100).toFixed(0)}%</span>
                </div>
              </div>
              
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-gray-700">Estimated Response Time:</span>
                <span className="text-sm font-semibold text-blue-600">{classification.estimatedResponseTime} minutes</span>
              </div>
              
              <div>
                <span className="text-sm font-medium text-gray-700">Suggested Agencies:</span>
                <div className="flex flex-wrap gap-2 mt-1">
                  {classification.suggestedAgencies.map((agency, index) => (
                    <span key={index} className="px-2 py-1 bg-blue-100 text-blue-700 rounded text-xs">
                      {agency}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {sosId && (
        <div className="space-y-6">
          {/* Status Overview */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="bg-white rounded-lg shadow-lg p-6">
              <h3 className="text-lg font-semibold text-gray-800 mb-3">📊 Status</h3>
              <div className="space-y-2">
                <div className="text-sm">
                  <span className="font-medium text-gray-700">SOS ID:</span>
                  <span className="ml-2 font-mono text-gray-600">{sosId.slice(0, 8)}...</span>
                </div>
                <div className="text-sm">
                  <span className="font-medium text-gray-700">Status:</span>
                  <span className={`ml-2 px-2 py-1 rounded text-xs font-semibold ${
                    status?.status === 'claimed' ? 'bg-green-100 text-green-800' :
                    status?.status === 'resolved' ? 'bg-blue-100 text-blue-800' :
                    'bg-yellow-100 text-yellow-800'
                  }`}>
                    {status?.status || 'open'}
                  </span>
                </div>
                <div className="text-sm">
                  <span className="font-medium text-gray-700">Priority:</span>
                  <span className={`ml-2 px-2 py-1 rounded text-xs font-semibold ${getPriorityColor((status?.priority || 'medium') as Priority)}`}>
                    {(status?.priority || 'medium').toUpperCase()}
                  </span>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-lg shadow-lg p-6">
              <h3 className="text-lg font-semibold text-gray-800 mb-3">👮 Response</h3>
              {claim ? (
                <div className="space-y-2">
                  <div className="text-sm">
                    <span className="font-medium text-gray-700">Claimed by:</span>
                    <span className="ml-2 text-gray-600">Organization {claim.org_id}</span>
                  </div>
                  <div className="text-sm">
                    <span className="font-medium text-gray-700">Time:</span>
                    <span className="ml-2 text-gray-600">{new Date(claim.claimed_at).toLocaleString()}</span>
                  </div>
                </div>
              ) : (
                <div className="text-sm text-gray-600">⏳ Waiting for response...</div>
              )}
            </div>

            <div className="bg-white rounded-lg shadow-lg p-6">
              <h3 className="text-lg font-semibold text-gray-800 mb-3">🚗 Route Info</h3>
              {routes.length ? (
                <div className="space-y-2">
                  {routes.slice(0, 2).map((r, idx) => (
                    <div key={r.id || idx} className="text-sm">
                      <span className="font-medium text-gray-700">ETA:</span>
                      <span className="ml-2 text-blue-600 font-semibold">{r.eta_minutes ?? '—'} min</span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-sm text-gray-600">📍 Route being calculated...</div>
              )}
            </div>
          </div>

          {/* Notifications and Chat */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Notifications */}
            <div className="bg-white rounded-lg shadow-lg p-6">
              <h3 className="text-lg font-semibold text-gray-800 mb-4">📢 Notifications Sent</h3>
              <div className="space-y-3 max-h-64 overflow-y-auto">
                {notifications.length ? notifications.map((n, idx) => (
                  <div key={n.id || idx} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                    <div className="flex items-center space-x-3">
                      <div className="w-2 h-2 bg-green-500 rounded-full"></div>
                      <div>
                        <div className="text-sm font-medium text-gray-800">
                          {n.org_id || n.name || 'Unknown Organization'}
                        </div>
                        <div className="text-xs text-gray-600">
                          {n.distance_m ? `${Math.round(n.distance_m / 1000 * 10) / 10} km away` : 'Distance unknown'}
                        </div>
                      </div>
                    </div>
                    <div className="text-xs text-gray-500">
                      {n.notified_at ? new Date(n.notified_at).toLocaleTimeString() : 'Just now'}
                    </div>
                  </div>
                )) : (
                  <div className="text-sm text-gray-600 text-center py-4">No notifications sent yet</div>
                )}
              </div>
            </div>

            {/* Chat */}
            <div className="bg-white rounded-lg shadow-lg p-6">
              <h3 className="text-lg font-semibold text-gray-800 mb-4">💬 Communication</h3>
              
              {/* Chat Messages */}
              <div className="space-y-3 max-h-48 overflow-y-auto mb-4">
                {chatMessages.length ? chatMessages.map((msg, idx) => (
                  <div key={idx} className={`p-3 rounded-lg ${
                    msg.senderName === (name || 'Citizen') 
                      ? 'bg-blue-100 ml-8' 
                      : 'bg-gray-100 mr-8'
                  }`}>
                    <div className="text-xs font-medium text-gray-600 mb-1">
                      {msg.senderName} • {new Date(msg.timestamp).toLocaleTimeString()}
                    </div>
                    <div className="text-sm text-gray-800">{msg.message}</div>
                  </div>
                )) : (
                  <div className="text-sm text-gray-600 text-center py-4">
                    No messages yet. Responders will communicate here.
                  </div>
                )}
              </div>

              {/* Chat Input */}
              <div className="flex space-x-2">
                <input
                  type="text"
                  value={newChatMessage}
                  onChange={(e) => setNewChatMessage(e.target.value)}
                  placeholder="Type a message..."
                  className="flex-1 border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  onKeyPress={(e) => e.key === 'Enter' && sendChatMessage()}
                />
                <button
                  onClick={sendChatMessage}
                  disabled={!newChatMessage.trim()}
                  className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-sm"
                >
                  Send
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}


