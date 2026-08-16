import React, { createContext, useContext, useState, useEffect } from 'react';

const SmartHomeContext = createContext();

// Monotonic log id factory. Date.now() alone collides when a Jarvis command
// toggles an appliance in the same millisecond it writes its own log entries,
// which produced duplicate React keys in the Jarvis activity feed.
let logSeq = 0;
const nextLogId = () => `log-${Date.now().toString(36)}-${++logSeq}`;

// Spoken aliases the voice core accepts for each appliance id.
const DEVICE_ALIASES = {
  ac: ['ac', 'a c', 'air conditioner', 'air conditioning', 'aircon', 'climate', 'thermostat', 'cooling'],
  fan: ['fan', 'ceiling fan', 'breeze'],
  lights: ['light', 'lights', 'lighting', 'lamp', 'lamps', 'rgb', 'ambient light'],
  fridge: ['fridge', 'refrigerator', 'freezer'],
  washer: ['washer', 'washing machine', 'laundry', 'wash'],
  tv: ['tv', 'television', 'telly', 'oled'],
  heater: ['heater', 'water heater', 'hot water', 'geyser', 'boiler'],
  ev: ['ev', 'e v', 'car', 'vehicle', 'car charger', 'ev charger'],
  workstation: ['workstation', 'server', 'computer', 'pc', 'office machine']
};

// Longest alias first so "air conditioner" wins over a stray "ac" substring.
const ALIAS_INDEX = Object.entries(DEVICE_ALIASES)
  .flatMap(([id, names]) => names.map(name => ({ id, name })))
  .sort((a, b) => b.name.length - a.name.length);

// Trailing `s?` so spoken plurals ("turn off the fans") still resolve.
const matchDeviceId = (text) => {
  const found = ALIAS_INDEX.find(({ name }) => new RegExp(`\\b${name}s?\\b`).test(text));
  return found ? found.id : null;
};

const firstNumber = (text) => {
  const m = text.match(/(-?\d+(?:\.\d+)?)/);
  return m ? parseFloat(m[1]) : null;
};

const initialAppliances = [
  {
    id: 'ac',
    name: 'Smart Climate AC',
    room: 'Living Room',
    powerDraw: 1.8, // kW
    status: true,
    mode: 'Cool',
    temp: 22,
    targetTemp: 22,
    fanSpeed: 'Auto',
    schedule: '22:00 - 06:00 Eco Mode',
    icon: 'Thermometer',
    category: 'HVAC'
  },
  {
    id: 'fan',
    name: 'Smart Ceiling Fan',
    room: 'Bedroom',
    powerDraw: 0.06, // kW
    status: true,
    speed: 3,
    breezeMode: true,
    schedule: 'Auto Motion Sense',
    icon: 'Wind',
    category: 'HVAC'
  },
  {
    id: 'lights',
    name: 'RGB Ambient Lighting',
    room: 'Living Room',
    powerDraw: 0.08, // kW
    status: true,
    brightness: 80,
    color: '#00f3ff',
    preset: 'Cyber Cyan',
    schedule: 'Dusk to 23:00',
    icon: 'Lightbulb',
    category: 'Lighting'
  },
  {
    id: 'fridge',
    name: 'Inverter Refrigerator',
    room: 'Kitchen',
    powerDraw: 0.18, // kW
    status: true,
    freezerTemp: -18,
    fridgeTemp: 3,
    ecoLock: true,
    schedule: 'Always On (Peak-Aware)',
    icon: 'Refrigerator',
    category: 'Kitchen'
  },
  {
    id: 'washer',
    name: 'Smart Eco Washer',
    room: 'Kitchen',
    powerDraw: 0.85, // kW
    status: false,
    cycle: 'Eco Cold 30°C',
    delayStart: '02:00 (Off-Peak)',
    progress: 0,
    schedule: 'Run at Low Tariff',
    icon: 'WashingMachine',
    category: 'Laundry'
  },
  {
    id: 'tv',
    name: '85" 4K OLED TV',
    room: 'Living Room',
    powerDraw: 0.14, // kW
    status: false,
    source: 'Jarvis OS Cinema',
    volume: 35,
    schedule: 'Manual',
    icon: 'Tv',
    category: 'Entertainment'
  },
  {
    id: 'heater',
    name: 'Heat Pump Water Heater',
    room: 'Garage',
    powerDraw: 1.5, // kW
    status: true,
    waterTemp: 55,
    targetTemp: 55,
    solarHeating: true,
    schedule: 'Heat via Solar 12:00',
    icon: 'Flame',
    category: 'Utility'
  },
  {
    id: 'ev',
    name: 'Level-2 EV Charger',
    room: 'Garage',
    powerDraw: 7.2, // kW
    status: false,
    chargeLimit: 80,
    currentBattery: 64,
    chargeRate: '7.2 kW',
    schedule: '01:00 AM cheap tariff',
    icon: 'Zap',
    category: 'Automotive'
  },
  {
    id: 'workstation',
    name: 'AI Workstation & Server',
    room: 'Office',
    powerDraw: 0.45, // kW
    status: true,
    ecoCompute: true,
    schedule: 'Neural Model Training',
    icon: 'Cpu',
    category: 'Office'
  }
];

const initialVectorAutomations = [
  {
    id: 'v1',
    deviceId: 'ac',
    deviceName: 'Smart Climate AC',
    room: 'Living Room',
    mode: 'Countdown',
    remainingSec: 1800, // 30 mins
    targetAction: 'Turn OFF',
    status: 'Running'
  },
  {
    id: 'v2',
    deviceId: 'fan',
    deviceName: 'Smart Ceiling Fan',
    room: 'Bedroom',
    mode: 'Circulate',
    onMin: 15,
    offMin: 10,
    currentCycle: 'ON (12:45 left)',
    status: 'Active Cycle'
  },
  {
    id: 'v3',
    deviceId: 'lights',
    deviceName: 'RGB Ambient Lighting',
    room: 'Living Room',
    mode: 'Schedule',
    nextActionTime: '06:00 PM',
    repeat: 'Everyday',
    targetAction: 'Turn ON (Preset: Cyber Cyan)',
    status: 'Scheduled'
  },
  {
    id: 'v4',
    deviceId: 'workstation',
    deviceName: 'AI Workstation & Server',
    room: 'Office',
    mode: 'Inching',
    durationSec: 30,
    remainingSec: 14,
    targetAction: 'Pulse Sync Task',
    status: 'Pulsing'
  },
  {
    id: 'v5',
    deviceId: 'tv',
    deviceName: '85" 4K OLED TV',
    room: 'Living Room',
    mode: 'Random',
    interval: 'Every 45 - 90 mins',
    securityMode: 'Occupancy Simulation',
    status: 'Enabled'
  }
];

const initialNotifications = [
  {
    id: 101,
    title: 'High Energy Usage Alert ⚡',
    message: 'Living Room AC consumed 35% more energy than usual in the past 2 hours.',
    priority: 'High',
    timestamp: '10:14 AM',
    read: false,
    category: 'Alert'
  },
  {
    id: 102,
    title: 'AI Tariff Optimization 🤖',
    message: 'Peak electricity usage detected. Shift heavy appliances (EV Charger, Washer) to off-peak slot.',
    priority: 'Medium',
    timestamp: '09:45 AM',
    read: false,
    category: 'Recommendation'
  },
  {
    id: 103,
    title: 'Energy Optimization 🔋',
    message: 'Battery level is low (18%). Eco-mode auto-throttled standby entertainment units.',
    priority: 'High',
    timestamp: '08:30 AM',
    read: true,
    category: 'Battery'
  },
  {
    id: 104,
    title: 'Solar Generation Peak ☀️',
    message: 'Rooftop solar array reaching maximum output of 5.8 kW. Edge Power Matrix fully charging.',
    priority: 'Low',
    timestamp: '07:15 AM',
    read: true,
    category: 'Solar'
  }
];

const initialAiRecommendations = [
  {
    id: 1,
    title: 'Pre-Cooling Activated for Peak Hours',
    description: 'Grid electricity tariff increases in 45 minutes ($0.42/kWh). Lowered thermostat by 2°C now using solar power.',
    savingsEstimate: '$2.40 / day',
    category: 'Tariff Optimization',
    impact: 'High',
    actionable: true,
    applied: true,
    time: '10 mins ago'
  },
  {
    id: 2,
    title: 'Shift Washing Machine to Off-Peak',
    description: 'Scheduled washer cycle to 02:00 AM automatically when solar/battery reserves cover 100% load.',
    savingsEstimate: '$1.15 / cycle',
    category: 'Automated Schedule',
    impact: 'Medium',
    actionable: true,
    applied: true,
    time: '25 mins ago'
  },
  {
    id: 3,
    title: 'Garage EV Charging Paused',
    description: 'Paused EV charger to prevent drawing expensive grid energy. Will resume at 01:00 AM off-peak rate.',
    savingsEstimate: '$4.80 / charge',
    category: 'Load Shedding',
    impact: 'High',
    actionable: true,
    applied: false,
    time: '1 hour ago'
  }
];

export const SmartHomeProvider = ({ children }) => {
  const [isAuthenticated, setIsAuthenticated] = useState(true);
  const [user, setUser] = useState({
    name: 'Alex Mercer',
    email: 'alex.mercer@edgeai.home',
    avatar: 'AM',
    role: 'System Administrator'
  });

  const [appliances, setAppliances] = useState(initialAppliances);
  const [vectorAutomations, setVectorAutomations] = useState(initialVectorAutomations);
  const [selectedRoom, setSelectedRoom] = useState('Living Room');
  const [ecoMode, setEcoMode] = useState(true);
  const [batteryLevel, setBatteryLevel] = useState(78); // %
  const [solarGeneration, setSolarGeneration] = useState(4.6); // kW
  const [gridImport, setGridImport] = useState(0.0); // kW
  const [gridExport, setGridExport] = useState(1.8); // kW
  const [dailyCost, setDailyCost] = useState(3.42); // $

  // Energy-Focused Metrics (Replacing CO2 references)
  const [energySavedPct, setEnergySavedPct] = useState(24.5); // %
  const [powerOptimizationScore, setPowerOptimizationScore] = useState(98); // 0-100
  const [renewableUtilization, setRenewableUtilization] = useState(94); // %
  const [automationEfficiency, setAutomationEfficiency] = useState(96); // %

  const [aiRecommendations, setAiRecommendations] = useState(initialAiRecommendations);
  const [activeTab, setActiveTab] = useState('dashboard'); // dashboard | digitaltwin | appliances | timing | ai | energyflow | sustainability | reports | iot | settings
  const [jarvisActive, setJarvisActive] = useState(false);
  const [notificationOpen, setNotificationOpen] = useState(false);
  const [notifications, setNotifications] = useState(initialNotifications);
  const [timeOfDayScenario, setTimeOfDayScenario] = useState('Day Solar Surplus');
  
  const [settings, setSettings] = useState({
    mqttBrokerUrl: 'mqtt://edge-ai-hub.local:1883',
    peakTariffRate: 0.48,
    offPeakTariffRate: 0.12,
    batteryMinBuffer: 15,
    autoLoadShedding: true,
    jarvisVoiceSpeed: 1.0,
    notificationAlerts: true
  });

  const [jarvisLogs, setJarvisLogs] = useState([
    { id: 1, text: "System initialized. Edge AI Neural Optimization online.", type: 'system', timestamp: '10:00:00' },
    { id: 2, text: "Solar array delivering 4.6 kW. Edge Power Matrix charging at 2.4 kW.", type: 'ai', timestamp: '10:02:15' }
  ]);

  const [telemetryHistory, setTelemetryHistory] = useState([
    { time: '06:00', actual: 1.2, predicted: 1.4, solar: 0.2, cost: 0.18 },
    { time: '08:00', actual: 3.5, predicted: 3.2, solar: 1.8, cost: 0.42 },
    { time: '10:00', actual: 2.8, predicted: 2.9, solar: 4.6, cost: 0.25 },
    { time: '12:00', actual: 4.1, predicted: 3.8, solar: 6.2, cost: 0.10 },
    { time: '14:00', actual: 3.2, predicted: 3.4, solar: 5.8, cost: 0.12 },
    { time: '16:00', actual: 2.4, predicted: 2.6, solar: 3.4, cost: 0.28 },
    { time: '18:00', actual: 4.8, predicted: 4.5, solar: 1.1, cost: 0.75 },
    { time: '20:00', actual: 3.9, predicted: 3.7, solar: 0.0, cost: 0.62 },
  ]);

  // Vector Automation Countdown Tick
  useEffect(() => {
    const timer = setInterval(() => {
      setVectorAutomations(prev => prev.map(item => {
        if (item.mode === 'Countdown' && item.remainingSec > 0 && item.status === 'Running') {
          const nextSec = item.remainingSec - 1;
          if (nextSec === 0) {
            return { ...item, remainingSec: 0, status: 'Completed' };
          }
          return { ...item, remainingSec: nextSec };
        }
        if (item.mode === 'Inching' && item.remainingSec > 0 && item.status === 'Pulsing') {
          const nextSec = item.remainingSec - 1;
          if (nextSec === 0) {
            return { ...item, remainingSec: 0, status: 'Pulse Finished' };
          }
          return { ...item, remainingSec: nextSec };
        }
        return item;
      }));
    }, 1000);

    return () => clearInterval(timer);
  }, []);

  // Telemetry stream generator tick
  useEffect(() => {
    const interval = setInterval(() => {
      const activeLoad = appliances.reduce((sum, app) => sum + (app.status ? app.powerDraw : 0), 0);
      const netLoad = parseFloat(activeLoad.toFixed(2));

      let baseSolar = 4.6;
      if (timeOfDayScenario === 'Night Battery Mode') baseSolar = 0.0;
      else if (timeOfDayScenario === 'Grid Peak Crisis') baseSolar = 1.2;

      const randomSolar = parseFloat(Math.max(0, baseSolar + (Math.random() * 0.4 - 0.2)).toFixed(2));
      setSolarGeneration(randomSolar);

      const powerSurplus = randomSolar - netLoad;
      if (powerSurplus > 0) {
        setGridImport(0.0);
        setGridExport(parseFloat(Math.min(powerSurplus, 4.0).toFixed(2)));
        setBatteryLevel(prev => Math.min(100, parseFloat((prev + 0.1).toFixed(1))));
      } else {
        const deficit = Math.abs(powerSurplus);
        if (batteryLevel > settings.batteryMinBuffer) {
          setBatteryLevel(prev => Math.max(settings.batteryMinBuffer, parseFloat((prev - 0.1).toFixed(1))));
          setGridImport(0.0);
          setGridExport(0.0);
        } else {
          setGridImport(parseFloat(deficit.toFixed(2)));
          setGridExport(0.0);
        }
      }

      setDailyCost(prev => parseFloat((prev + (gridImport * 0.0001)).toFixed(2)));
      setEnergySavedPct(prev => parseFloat(Math.min(38, prev + 0.01).toFixed(1)));
    }, 3000);

    return () => clearInterval(interval);
  }, [appliances, batteryLevel, gridImport, timeOfDayScenario, settings.batteryMinBuffer]);

  const toggleAppliance = (id) => {
    setAppliances(prev => prev.map(app => {
      if (app.id === id) {
        const nextStatus = !app.status;
        const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
        setJarvisLogs(logs => [
          {
            id: nextLogId(),
            text: `Manual Override: Turned ${nextStatus ? 'ON' : 'OFF'} ${app.name} (${app.room}). Power delta: ${nextStatus ? '+' : '-'}${app.powerDraw} kW.`,
            type: 'user',
            timestamp: timeStr
          },
          ...logs.slice(0, 15)
        ]);
        return { ...app, status: nextStatus };
      }
      return app;
    }));
  };

  const updateAppliance = (id, newProps) => {
    setAppliances(prev => prev.map(app => app.id === id ? { ...app, ...newProps } : app));
  };

  // Add 5-Vector Automations
  const addVectorAutomation = (newAuto) => {
    setVectorAutomations(prev => [newAuto, ...prev]);
  };

  const cancelVectorAutomation = (id) => {
    setVectorAutomations(prev => prev.filter(a => a.id !== id));
  };

  const applyRecommendation = (id) => {
    setAiRecommendations(prev => prev.map(rec => rec.id === id ? { ...rec, applied: true } : rec));
    const rec = aiRecommendations.find(r => r.id === id);
    if (rec) {
      setJarvisLogs(logs => [
        {
          id: nextLogId(),
          text: `Applied Recommendation: "${rec.title}". Optimized home energy load.`,
          type: 'ai',
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
        },
        ...logs.slice(0, 15)
      ]);
    }
  };

  const markNotificationRead = (id) => {
    setNotifications(prev => prev.map(n => n.id === id ? { ...n, read: true } : n));
  };

  const clearAllNotifications = () => {
    setNotifications([]);
  };

  const loginUser = (email, password) => {
    setUser({
      name: email.split('@')[0].toUpperCase(),
      email,
      avatar: email.substring(0, 2).toUpperCase(),
      role: 'System Administrator'
    });
    setIsAuthenticated(true);
    setActiveTab('dashboard');
  };

  const logoutUser = () => {
    setIsAuthenticated(false);
  };

  // ---------------------------------------------------------------------------
  // Extended intent resolver.
  // Runs ONLY when none of the original hard-coded phrases matched, so every
  // pre-existing command keeps its exact original response. Returns null when it
  // has nothing better to say, letting the original generic reply stand.
  // ---------------------------------------------------------------------------
  const resolveExtendedIntent = (text) => {
    const deviceId = matchDeviceId(text);
    const device = deviceId ? appliances.find(a => a.id === deviceId) : null;

    const wantsOff = /\b(turn off|switch off|shut off|shut down|power off|kill|stop|disable|deactivate)\b/.test(text);
    const wantsOn = /\b(turn on|switch on|power on|start|enable|activate|fire up)\b/.test(text);
    const wantsToggle = /\b(toggle|flip)\b/.test(text);
    const isQuestion = /\b(what|what's|whats|how|status|state|report|tell me|show|is the|are the|level|much)\b/.test(text);

    // --- Whole-home commands -------------------------------------------------
    if (/\b(everything|all devices|all appliances|all lights|whole house|all of it)\b/.test(text)) {
      if (wantsOff) {
        const targets = /\ball lights\b/.test(text) ? ['lights'] : appliances.filter(a => a.id !== 'fridge').map(a => a.id);
        const shed = appliances.filter(a => targets.includes(a.id) && a.status);
        const savedKw = shed.reduce((sum, a) => sum + a.powerDraw, 0);
        if (!shed.length) return "Those units are already powered down. No further load to shed.";
        setAppliances(prev => prev.map(a => targets.includes(a.id) ? { ...a, status: false } : a));
        return `Powering down ${shed.length} unit${shed.length > 1 ? 's' : ''}: ${shed.map(a => a.name).join(', ')}. Load reduced by ${savedKw.toFixed(2)} kW. Refrigeration left online to protect stored food.`;
      }
      if (wantsOn) {
        const targets = /\ball lights\b/.test(text) ? ['lights'] : null;
        if (targets) {
          setAppliances(prev => prev.map(a => targets.includes(a.id) ? { ...a, status: true } : a));
          return "All ambient lighting restored to Cyber Cyan preset at 80% brightness.";
        }
      }
    }

    // --- Scene / security ----------------------------------------------------
    if (/\b(good ?night|bed ?time|sleep mode|night mode)\b/.test(text)) {
      setAppliances(prev => prev.map(a => ['tv', 'lights', 'workstation'].includes(a.id) ? { ...a, status: false } : a));
      setTimeOfDayScenario('Night Battery Mode');
      return "Goodnight. Entertainment, lighting and compute nodes powered down. Home switched to Night Battery Mode, climate holding at 22°C.";
    }
    if (/\b(good ?morning|wake up|morning mode)\b/.test(text)) {
      setAppliances(prev => prev.map(a => ['lights'].includes(a.id) ? { ...a, status: true } : a));
      setTimeOfDayScenario('Day Solar Surplus');
      return `Good morning. Lighting restored and the array is scheduled for Day Solar Surplus. Storage is at ${batteryLevel}% with ${solarGeneration} kW incoming.`;
    }
    if (/\b(away|leaving|vacation|holiday mode)\b/.test(text)) {
      setAppliances(prev => prev.map(a => ['fridge', 'heater'].includes(a.id) ? a : { ...a, status: false }));
      return "Away Mode engaged. Non-essential loads shed, refrigeration and water heating maintained, occupancy simulation active on the living room display.";
    }

    // --- Device parameter control -------------------------------------------
    const num = firstNumber(text);

    if (deviceId === 'lights' && /\b(dim|brightness|bright|darker|brighter)\b/.test(text)) {
      const current = device?.brightness ?? 80;
      let next = num !== null ? num : /\b(dim|darker)\b/.test(text) ? current - 30 : current + 20;
      next = Math.max(0, Math.min(100, Math.round(next)));
      updateAppliance('lights', { brightness: next, status: next > 0 });
      return `Ambient lighting set to ${next}% brightness. Draw adjusted to approximately ${(0.08 * next / 100).toFixed(3)} kW.`;
    }

    // Bare "set temperature to 24" names no device — climate is the implied target.
    const climateImplied = deviceId === 'ac' || (!deviceId && /\b(temperature|temp|degrees|celsius|thermostat)\b/.test(text));

    if (climateImplied && (num !== null) && /\b(set|temperature|temp|degrees|celsius|cool|warm)\b/.test(text)) {
      const target = Math.max(16, Math.min(30, Math.round(num)));
      updateAppliance('ac', { targetTemp: target, temp: target, status: true });
      return `Climate target set to ${target}°C in ${appliances.find(a => a.id === 'ac')?.mode || 'Cool'} mode. Estimated draw 1.8 kW, offset by solar while the array holds output.`;
    }

    if (deviceId === 'fan' && (num !== null) && /\b(speed|set|level)\b/.test(text)) {
      const speed = Math.max(1, Math.min(5, Math.round(num)));
      updateAppliance('fan', { speed, status: true });
      return `Ceiling fan speed set to ${speed}. Drawing 0.06 kW — the most efficient comfort option available.`;
    }

    // "set the volume to 20" implies the display when no other device is named.
    const volumeImplied = deviceId === 'tv' || (!deviceId && /\b(volume|sound)\b/.test(text));

    if (volumeImplied && (num !== null) && /\b(volume|sound|loud)\b/.test(text)) {
      const volume = Math.max(0, Math.min(100, Math.round(num)));
      updateAppliance('tv', { volume });
      return `Display volume set to ${volume}%.`;
    }

    if (deviceId === 'ev' && (num !== null) && /\b(limit|charge to|percent|%)\b/.test(text)) {
      const limit = Math.max(20, Math.min(100, Math.round(num)));
      updateAppliance('ev', { chargeLimit: limit });
      return `EV charge ceiling set to ${limit}%. Vehicle is currently at ${appliances.find(a => a.id === 'ev')?.currentBattery ?? 64}%, scheduled for the 01:00 off-peak window.`;
    }

    // --- Generic device power control ---------------------------------------
    if (device && (wantsOff || wantsOn || wantsToggle)) {
      const nextStatus = wantsToggle ? !device.status : wantsOn;
      if (device.status === nextStatus) {
        return `${device.name} in the ${device.room} is already ${nextStatus ? 'online' : 'powered down'}. No action required.`;
      }
      updateAppliance(deviceId, { status: nextStatus });
      const verb = nextStatus ? 'Engaging' : 'Powering down';
      const delta = nextStatus
        ? `Load increased by ${device.powerDraw} kW.`
        : `Estimated saving: ${device.powerDraw} kW per hour.`;
      return `${verb} ${device.name} in the ${device.room}. ${delta}`;
    }

    // --- Device status queries ----------------------------------------------
    if (device && isQuestion) {
      return `${device.name} in the ${device.room} is currently ${device.status ? 'online' : 'offline'}, rated at ${device.powerDraw} kW. Schedule: ${device.schedule}.`;
    }

    // --- Home-wide telemetry queries ----------------------------------------
    if (/\b(consumption|using|usage|loads?|draw|power right now|total power)\b/.test(text)) {
      const live = appliances.filter(a => a.status);
      const total = live.reduce((sum, a) => sum + a.powerDraw, 0);
      return `Total live draw is ${total.toFixed(2)} kW across ${live.length} active units. The largest consumer is ${live.slice().sort((a, b) => b.powerDraw - a.powerDraw)[0]?.name || 'none'}.`;
    }

    if (/\b(costs?|bills?|tariffs?|prices?|expensive|spend|money)\b/.test(text)) {
      return `Today's running cost is $${dailyCost.toFixed(2)}. Peak tariff is $${settings.peakTariffRate} per kWh against an off-peak rate of $${settings.offPeakTariffRate}. Heavy loads are already deferred to the cheap window.`;
    }

    if (/\b(grid|import|export|selling|feeding)\b/.test(text)) {
      return gridImport > 0
        ? `Drawing ${gridImport} kW from the grid because storage has reached its ${settings.batteryMinBuffer}% reserve floor.`
        : `Zero grid import. Currently exporting ${gridExport} kW of surplus solar back to the network.`;
    }

    if (/\b(status|report|summary|overview|how is the (home|house|system)|everything ok|diagnostic)\b/.test(text)) {
      const live = appliances.filter(a => a.status);
      const total = live.reduce((sum, a) => sum + a.powerDraw, 0);
      return `System report: ${live.length} of ${appliances.length} units online drawing ${total.toFixed(2)} kW. Solar at ${solarGeneration} kW, storage ${batteryLevel}%, grid import ${gridImport} kW. Optimization score ${powerOptimizationScore} out of 100, renewable utilization ${renewableUtilization}%. Today's cost stands at $${dailyCost.toFixed(2)}.`;
    }

    if (/\b(savings?|saved|efficiency|optimi[sz]ation|scores?|renewable|green)\b/.test(text)) {
      return `Energy saved today is ${energySavedPct}% against baseline. Optimization score ${powerOptimizationScore}, renewable utilization ${renewableUtilization}%, automation efficiency ${automationEfficiency}%.`;
    }

    if (/\b(notifications?|alerts?|messages?|anything wrong|warnings?)\b/.test(text)) {
      return unreadNotificationCount > 0
        ? `You have ${unreadNotificationCount} unread alert${unreadNotificationCount > 1 ? 's' : ''}. Most recent: ${notifications.find(n => !n.read)?.title || 'none'}.`
        : "No unread alerts. All subsystems nominal.";
    }

    if (/\b(automations?|schedules?|timers?|countdowns?|routines?)\b/.test(text)) {
      const running = vectorAutomations.filter(a => a.status !== 'Completed');
      return `${running.length} vector automation${running.length === 1 ? '' : 's'} active: ${running.map(a => `${a.deviceName} in ${a.mode} mode`).join('; ') || 'none'}.`;
    }

    if (/\b(recommendations?|suggestions?|suggest|advice|optimi[sz]e|what should i)\b/.test(text)) {
      const pending = aiRecommendations.find(r => !r.applied);
      return pending
        ? `Pending recommendation: ${pending.title}. ${pending.description} Projected saving ${pending.savingsEstimate}.`
        : "All current recommendations have been applied. The home is running at its optimal configuration.";
    }

    if (/\b(disable eco|eco off|turn off eco|normal mode|exit eco)\b/.test(text)) {
      setEcoMode(false);
      return "Eco Mode disengaged. Comfort priority restored — I will keep monitoring tariff exposure and warn you before peak pricing.";
    }

    // --- Conversational ------------------------------------------------------
    if (/\b(hello|hi|hey|good evening|are you there|jarvis)\b/.test(text) && text.split(/\s+/).length <= 4) {
      return `Online and listening, ${user.name.split(' ')[0]}. Storage at ${batteryLevel}%, solar at ${solarGeneration} kW. What do you need?`;
    }
    if (/\b(who are you|what are you|your name)\b/.test(text)) {
      return "I am Jarvis, the Edge AI neural voice core for this residence. I run entirely on the local edge hub — no cloud round trip, no data leaving the house.";
    }
    if (/\b(thank you|thanks|good job|well done)\b/.test(text)) {
      return "At your service. I will keep the home optimized.";
    }
    if (/\b(help|what can you do|commands|capabilities)\b/.test(text)) {
      return "I can switch any appliance on or off, set climate temperature, lighting brightness, fan speed and EV charge limits, run Goodnight, Good Morning and Away scenes, and report on consumption, cost, grid flow, storage, savings, alerts and automations. Just say what you want.";
    }
    if (/\b(time|clock|what time)\b/.test(text)) {
      return `Local time is ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}. Current scenario profile: ${timeOfDayScenario}.`;
    }

    return null;
  };

  const processJarvisCommand = (commandText) => {
    const text = commandText.toLowerCase();
    const DEFAULT_RESPONSE = "I have analyzed your smart home system. Everything is operating within peak green parameters.";
    let responseText = DEFAULT_RESPONSE;

    if (text.includes('why was ac changed') || text.includes('why eco mode') || text.includes('why did you turn off')) {
      responseText = "High ambient temperature and increased peak tariff energy usage detected. Eco Mode activated to reduce power consumption by 1.8 kW while maintaining 22°C comfort.";
    } else if (text.includes('turn off ac') || text.includes('ac off')) {
      toggleAppliance('ac');
      responseText = "Air conditioner powered off. Estimated energy savings: 1.8 kW/hr.";
    } else if (text.includes('turn on ac') || text.includes('ac on')) {
      updateAppliance('ac', { status: true });
      responseText = "Air conditioner engaged in Eco Cool mode set to 22°C.";
    } else if (text.includes('office') || text.includes('workstation')) {
      responseText = "Office AI Workstation is running in Eco-Compute mode at 0.45 kW using clean solar power.";
    } else if (text.includes('battery') || text.includes('power matrix') || text.includes('storage')) {
      responseText = `Edge Power Matrix storage array state of charge is at ${batteryLevel}%. Running solar self-consumption strategy.`;
    } else if (text.includes('solar') || text.includes('generation')) {
      responseText = `Solar roof array is generating ${solarGeneration} kW of clean energy. Zero grid dependence detected.`;
    } else if (text.includes('charge ev') || text.includes('ev charger')) {
      toggleAppliance('ev');
      responseText = "EV Fast Charger toggled. Charging rate set to 7.2 kW using direct solar & battery storage.";
    } else if (text.includes('eco mode') || text.includes('save energy')) {
      setEcoMode(true);
      updateAppliance('tv', { status: false });
      responseText = "Eco Mode fully engaged! TV powered down, thermostat optimized to 22°C, and battery export activated.";
    }

    // Nothing in the original phrase table matched — try the extended resolver
    // before falling back to the generic reply.
    if (responseText === DEFAULT_RESPONSE) {
      const extended = resolveExtendedIntent(text);
      if (extended) responseText = extended;
    }

    const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    setJarvisLogs(logs => [
      { id: nextLogId(), text: commandText, type: 'user', timestamp: timeStr },
      { id: nextLogId(), text: responseText, type: 'ai', timestamp: timeStr },
      ...logs.slice(0, 15)
    ]);

    return responseText;
  };

  const totalConsumption = parseFloat(appliances.reduce((sum, app) => sum + (app.status ? app.powerDraw : 0), 0).toFixed(2));
  const unreadNotificationCount = notifications.filter(n => !n.read).length;

  return (
    <SmartHomeContext.Provider value={{
      isAuthenticated,
      user,
      loginUser,
      logoutUser,
      appliances,
      toggleAppliance,
      updateAppliance,
      vectorAutomations,
      addVectorAutomation,
      cancelVectorAutomation,
      selectedRoom,
      setSelectedRoom,
      ecoMode,
      setEcoMode,
      batteryLevel,
      solarGeneration,
      gridImport,
      gridExport,
      totalConsumption,
      dailyCost,
      energySavedPct,
      powerOptimizationScore,
      renewableUtilization,
      automationEfficiency,
      aiRecommendations,
      applyRecommendation,
      activeTab,
      setActiveTab,
      jarvisActive,
      setJarvisActive,
      notificationOpen,
      setNotificationOpen,
      notifications,
      unreadNotificationCount,
      markNotificationRead,
      clearAllNotifications,
      jarvisLogs,
      processJarvisCommand,
      telemetryHistory,
      timeOfDayScenario,
      setTimeOfDayScenario,
      settings,
      setSettings
    }}>
      {children}
    </SmartHomeContext.Provider>
  );
};

export const useSmartHome = () => useContext(SmartHomeContext);
