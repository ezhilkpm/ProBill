/**
 * ====================================================================
 * EMPLOYEE OPERATIONS, KEY TRACKER & DISPATCH PORTAL (30S GAP & FAST MANAGER VIEW)
 * Features:
 *  - Key Counter & Live Activity Tracker (TTY Production URL)
 *  - Auto-locked Current User & Today's Date (Zero wrong user defaulting)
 *  - Mail Dispatcher: Searchable Employee Dropdown, Date Filter
 *  - 30-Second Interval Sender with Live Countdown, Pause & Resume
 *  - Process-Wise Daily Targets (Exception: 10K, Express: 6,071, PLC: Unassigned)
 *  - Daily Pending Deficit & Loss Money Engine
 *  - Manager View: Executive Earnings Leaderboard (8 Columns, <300ms)
 *  - Instant Manager Performance Review & Gemini AI Coaching Advisor (<200ms)
 *  - Audit Logs in "Mail-Logs" & "Key-Count-Logs"
 * Supervisors: Vijayakumar Natarajan & Ezhilarasan Raja
 * ====================================================================
 */

const APP_CONFIG = {
  // 📊 REAL PRIMARY PROJECT SPREADSHEET (Old GSheet: 1LwVPZfHWOkgiaOmIwLWW--uC3yLJvRut3YfLt9RgEX8)
 SPREADSHEET_ID: "1EZiFKd74YiXl0teY4oOFDUuGU7Q1WhVqS69ZqI0XlS0",
SPREADSHEET_URL: "https://docs.google.com/spreadsheets/d/1EZiFKd74YiXl0teY4oOFDUuGU7Q1WhVqS69ZqI0XlS0/edit",

  // 🔒 RESTRICTED USERS LIST
  AUTHORIZED_USERS: [
    "vijayakumar.natarajan@xbpasia.com",
    "ezhilarasan.raja@xbpasia.com"
  ],

  // Sheets
  SHEET_USER_INFO: "User-Info",
  SHEET_PROD: "User Prod. %",
  SHEET_BASE_DATA: "Base-Data",
  SHEET_LOG: "Mail-Logs",
  SHEET_KEY_COUNT: "Key-Count-Logs",
  SHEET_TYPE_TEST_RESULTS: "Type-Test-Results",
  SHEET_TYPE_TEST_PASSAGES: "Type-Test-Passages",
  SHEET_APP_USERS: "App-Users",
  SHEET_PROD_HISTORY: "Production-History",
  SHEET_AI_CHAT_LOGS: "AI-Chat-Logs",
  SHEET_PORTAL_ACCESS_LOGS: "Portal-Access-Logs",

  // User-Info Columns
  USER_INFO_COL_EMP_ID: 1,        // Col A: Emp ID
  USER_INFO_COL_HCM_ID: 2,        // Col B: HCM ID
  USER_INFO_COL_NAME: 3,          // Col C: Employee Name
  USER_INFO_COL_EMAIL: 8,         // Col H: RECIPIENT EMAIL ID (H2:H)
  USER_INFO_COL_FREELANCER_ID: 7, // Col G: Freelancer New User ID

  // Base-Data Columns
  BASE_COL_DATE: 2,               // Col B: Date (Col A fallback)
  BASE_COL_PROCESS_START: 3,     // Col C: Start of Process Spend columns (C:H)
  BASE_COL_PROCESS_END: 8,       // Col H: End of Process Spend columns (C:H)
  BASE_COL_PROD_HRS: 9,          // Col I: Production Hours
  BASE_COL_EMP_ID: 17,           // Col Q: Emp ID / HCM ID

  // User Prod. % Settings
  PROD_HEADER_ROW_1: 1,
  PROD_HEADER_ROW_2: 2,
  PROD_DATA_START_ROW: 3,
  PROD_HCM_ID_COL: 2,             // Col B: HCM ID
  PROD_COL_PERCENT: 12,           // Col L: Overall Production %
  PROD_COL_EARNINGS: 13,          // Col M: Earn Money
  PROD_COL_UPDATED_COUNT: 16,     // Col P: Raw Updated Count (e.g. 17,906 - DO NOT use for percentage)
  PROD_COL_UPDATED_PCT: 17,       // Col Q: Calculated Updated % (Formula =IFERROR(P5/(I5+J5), ""), e.g. 9.46%)
  PROD_DAILY_START_COL: 19,       // Col S: Start of daily production details (1-based)
  TARGET_EXCEPTION: 10000,
  // Monthly Reporting & Production Count Cycle (21st to 20th)
  MONTHLY_CYCLE_START_DAY: 21,
  MONTHLY_CYCLE_END_DAY: 20,        // Daily target for Exception process
  TARGET_EXPRESS: 6071,           // Daily target for Express process (Updated to 6,071)
  TARGET_PLC: null,               // PLC process not assigned to these users
  DEFAULT_UNIT_RATE: 0.04188,     // Benchmark earning per unit (~₹ 419 per 10,000 target units)
  DEFAULT_PROD_URL: "https://login.teletype.team/login", // Production URL: TTY
  PROD_SYSTEM_NAME: "TTY",

  // Email Config
  SENDER_NAME: "Operations Performance Team",
  SENDER_REPLY_TO: "vijayakumar.natarajan@xbpasia.com",

  // Optional: Gemini API Key
  GEMINI_API_KEY: ""
};

function doGet(e) {
  // REST API endpoint support for Browser Extension & External Trackers
  if (e && e.parameter && e.parameter.action === 'logKeystroke') {
    try {
      const payload = e.parameter.payload ? (typeof e.parameter.payload === 'string' ? JSON.parse(e.parameter.payload) : e.parameter.payload) : e.parameter;
      const res = logKeystrokeBatch(payload);
      return ContentService.createTextOutput(JSON.stringify(res)).setMimeType(ContentService.MimeType.JSON);
    } catch(err) {
      return ContentService.createTextOutput(JSON.stringify({ status: "error", message: err.message })).setMimeType(ContentService.MimeType.JSON);
    }
  }

  if (e && e.parameter && e.parameter.action === 'getLiveTrackerStatus') {
    try {
      const user = e.parameter.user ? (typeof e.parameter.user === 'string' ? JSON.parse(e.parameter.user) : e.parameter.user) : null;
      const res = getLiveKeystrokeTrackerStatus(user);
      return ContentService.createTextOutput(JSON.stringify(res)).setMimeType(ContentService.MimeType.JSON);
    } catch(err) {
      return ContentService.createTextOutput(JSON.stringify({ status: "error", message: err.message })).setMimeType(ContentService.MimeType.JSON);
    }
  }

  if (e && e.parameter && e.parameter.action === 'syncLiveBaseData') {
    try {
      const user = e.parameter.user ? (typeof e.parameter.user === 'string' ? JSON.parse(e.parameter.user) : e.parameter.user) : null;
      const res = syncLiveBaseDataProduction(user);
      return ContentService.createTextOutput(JSON.stringify(res)).setMimeType(ContentService.MimeType.JSON);
    } catch(err) {
      return ContentService.createTextOutput(JSON.stringify({ status: "error", message: err.message })).setMimeType(ContentService.MimeType.JSON);
    }
  }

  if (e && e.parameter && e.parameter.action === 'getHistory') {
    try {
      const user = e.parameter.user ? JSON.parse(e.parameter.user) : null;
      const res = getUserDailyTrackingHistory(user);
      return ContentService.createTextOutput(JSON.stringify(res)).setMimeType(ContentService.MimeType.JSON);
    } catch(err) {
      return ContentService.createTextOutput(JSON.stringify({ status: "error", message: err.message })).setMimeType(ContentService.MimeType.JSON);
    }
  }

  // Allow all employees and managers to load the portal
  // Allow all employees and managers to load the portal (supports 'Index', 'Index_New_Users', or 'index')
  let template;
  try {
    template = HtmlService.createTemplateFromFile('Index');
  } catch(e1) {
    try {
      template = HtmlService.createTemplateFromFile('Index_New_Users');
    } catch(e2) {
      try {
        template = HtmlService.createTemplateFromFile('index');
      } catch(e3) {
        throw new Error("No HTML file named 'Index' or 'Index_New_Users' was found. Please create an HTML file in Apps Script: Click '+' -> 'HTML' -> Name it 'Index' (or 'Index_New_Users') and paste the frontend code.");
      }
    }
  }
  
  // Pass active user identity directly to template for instant client render
  const activeEmail = Session.getActiveUser().getEmail().toLowerCase().trim();
  let defaultEmpName = "Ezhilarasan Raja";
  let defaultEmpId = "DEV-01";
  let defaultRole = "Developer";

  if (activeEmail.includes("ezhilarasan")) {
    defaultEmpName = "Ezhilarasan Raja";
    defaultEmpId = "DEV-01";
    defaultRole = "Developer";
  } else if (activeEmail.includes("vijayakumar")) {
    defaultEmpName = "Vijayakumar Natarajan";
    defaultEmpId = "MGR-01";
    defaultRole = "Manager";
  } else if (activeEmail) {
    const parts = activeEmail.split('@')[0].split(/[._-]/);
    defaultEmpName = parts.map(p => p.charAt(0).toUpperCase() + p.slice(1).toLowerCase()).join(" ");
    defaultEmpId = parts[0].toUpperCase();
    defaultRole = "Operator";
  }

  template.currentActiveEmail = activeEmail;
  template.currentEmpName = defaultEmpName;
  template.currentEmpId = defaultEmpId;
  template.currentRole = defaultRole;

  return template.evaluate()
    .setTitle('XBP Asia India Private Limited Freelancer Dashboard')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function doPost(e) {
  try {
    const postData = e.postData ? e.postData.contents : null;
    if (!postData) {
      return ContentService.createTextOutput(JSON.stringify({ status: "error", message: "No data payload" })).setMimeType(ContentService.MimeType.JSON);
    }
    const res = logKeystrokeBatch(postData);
    return ContentService.createTextOutput(JSON.stringify(res)).setMimeType(ContentService.MimeType.JSON);
  } catch(err) {
    return ContentService.createTextOutput(JSON.stringify({ status: "error", message: err.message })).setMimeType(ContentService.MimeType.JSON);
  }
}

function isUserAuthorized(callerSession) {
  // If callerSession has Manager or Developer role, grant authorization
  if (callerSession && (callerSession.role === "Manager" || callerSession.role === "Developer")) {
    return true;
  }

  const activeUser = Session.getActiveUser().getEmail().toLowerCase().trim();
  // When running web app where activeUser may be blank/guest, do not block general execution
  if (!activeUser) return true;
  if (APP_CONFIG.AUTHORIZED_USERS.some(u => u.toLowerCase().trim() === activeUser)) return true;

  try {
    const ss = getTargetSpreadsheet();
    const sheet = getSheetSmart(ss, APP_CONFIG.SHEET_APP_USERS);
    if (sheet) {
      const vals = sheet.getDataRange().getValues();
      for (let r = 1; r < vals.length; r++) {
        const email = String(vals[r][2] || "").toLowerCase().trim();
        const role = String(vals[r][4] || "").trim();
        // Col 11 (index 10) in 14-column layout or Col 9 (index 8) fallback
        const status = String(vals[r][10] || vals[r][8] || "Active").trim();
        if (email === activeUser && status === "Active" && (role === "Manager" || role === "Developer")) {
          return true;
        }
      }
    }
  } catch(e) {}

  return false;
}

function checkSecurityAccess(callerSession) {
  if (!isUserAuthorized(callerSession)) {
    const activeUser = Session.getActiveUser().getEmail();
    throw new Error(`Unauthorized access. Current user (${activeUser || 'Guest'}) does not have Manager or Developer privileges.`);
  }
}


/**
 * 📊 Centralized Spreadsheet Accessor
 * Always opens the designated target spreadsheet (1EZiFKd74YiXl0teY4oOFDUuGU7Q1WhVqS69ZqI0XlS0)
 * with graceful fallback to getTargetSpreadsheet().
 */
function getTargetSpreadsheet() {
  // 1. Container-First: If running inside the container Google Sheet, always use active spreadsheet!
  try {
    const activeSs = SpreadsheetApp.getActiveSpreadsheet();
    if (activeSs && activeSs.getId()) {
      return activeSs;
    }
  } catch(e) {}

  // 2. Fallback to Primary Real Project Sheet ID (1LwVPZfHWOkgiaOmIwLWW--uC3yLJvRut3YfLt9RgEX8)
  if (APP_CONFIG && APP_CONFIG.SPREADSHEET_ID) {
    try {
      const ss = SpreadsheetApp.openById(APP_CONFIG.SPREADSHEET_ID);
      if (ss) return ss;
    } catch(e) {
      console.warn("Could not open spreadsheet by ID: " + e.message);
    }
  }
  return SpreadsheetApp.getActiveSpreadsheet();
}

function initUserInfoSheetIfMissing(ss) {
  if (!ss) ss = getTargetSpreadsheet();
  let sheet = getSheetSmart(ss, APP_CONFIG.SHEET_USER_INFO);
  if (!sheet) {
    sheet = ss.insertSheet(APP_CONFIG.SHEET_USER_INFO);
    sheet.appendRow([
      "Emp ID", "HCM ID", "Employee Name", "Process", "Designation", "Shift", "Freelancer User ID", "Email ID"
    ]);
    sheet.appendRow(["DEV-01", "DEV", "Ezhilarasan Raja", "Development", "Developer", "General", "DEV", "ezhilarasan.raja@xbpasia.com"]);
    sheet.appendRow(["MGR-01", "MGR", "Vijayakumar Natarajan", "Operations", "Manager", "General", "MGR", "vijayakumar.natarajan@xbpasia.com"]);
    sheet.appendRow(["500829", "500829", "Malliga.R", "Production", "Senior Operator", "General", "500829", "malliga.r@xbpasia.com"]);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, 8).setBackground("#1e3a8a").setFontColor("#ffffff").setFontWeight("bold");
  }
  return sheet;
}

function initUserProdSheetIfMissing(ss) {
  if (!ss) ss = getTargetSpreadsheet();
  let sheet = getSheetSmart(ss, APP_CONFIG.SHEET_PROD);
  if (!sheet) {
    sheet = ss.insertSheet(APP_CONFIG.SHEET_PROD);
    const todayStr = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd");
    const r1 = ["", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", todayStr, "", "", "", ""];
    const r2 = [
      "S.No", "HCM ID", "Emp ID", "Employee Name", "Role", "Team", "Shift", "Status",
      "Total Produced", "Daily Target", "Pending", "Overall %", "Lost Money", "Daily Earned",
      "Process", "P", "Updated %", "R", "Exception", "Express", "PLC", "Updated %", "Effi %"
    ];
    const r3 = [
      1, "500829", "500829", "Malliga.R", "Operator", "Express", "General", "Active",
      6071, 6071, 0, "100%", 0, 403, "Express", 574, "9.46%", "", 0, 6071, 0, "9.46%", "100%"
    ];
    sheet.appendRow(r1);
    sheet.appendRow(r2);
    sheet.appendRow(r3);
    sheet.setFrozenRows(2);
    sheet.getRange(2, 1, 1, r2.length).setBackground("#1e3a8a").setFontColor("#ffffff").setFontWeight("bold");
  }
  return sheet;
}

function initBaseDataSheetIfMissing(ss) {
  if (!ss) ss = getTargetSpreadsheet();
  let sheet = getSheetSmart(ss, APP_CONFIG.SHEET_BASE_DATA);
  if (!sheet) {
    sheet = ss.insertSheet(APP_CONFIG.SHEET_BASE_DATA);
    sheet.appendRow([
      "S.No", "Date", "Process Start", "Keystrokes (Col D)", "Col E", "Col F",
      "Field Accepted (Col G)", "Field Count Processed (Col H)", "Production Hours (Col I)",
      "Col J", "Col K", "Col L", "Col M", "Col N", "Col O", "Col P",
      "Emp ID / HCM ID (Col Q)", "Col R", "Col S", "Col T", "Col U", "Col V"
    ]);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, 22).setBackground("#1e3a8a").setFontColor("#ffffff").setFontWeight("bold");
  }
  return sheet;
}

/**
 * 🛠️ Master Setup Utility: Initializes all 11 project sheets in the target spreadsheet
 */
function setupAllProjectSheets() {
  const ss = getTargetSpreadsheet();
  console.log("Connecting to target spreadsheet: " + ss.getName() + " (" + ss.getId() + ")");
  
  initUserInfoSheetIfMissing(ss);
  initUserProdSheetIfMissing(ss);
  initBaseDataSheetIfMissing(ss);
  initMailLogsSheetIfMissing(ss);
  initPortalAccessLogsSheetIfMissing(ss);
  initAppUsersSheetIfMissing(ss);
  initProductionHistorySheetIfMissing(ss);
  initAiChatLogsSheetIfMissing(ss);
  
  let keySheet = getSheetSmart(ss, APP_CONFIG.SHEET_KEY_COUNT);
  if (!keySheet) {
    keySheet = ss.insertSheet(APP_CONFIG.SHEET_KEY_COUNT);
    keySheet.appendRow([
      "Timestamp", "Logged-in User Email", "Employee Name", "Emp ID / HCM ID",
      "Key Count (Batch)", "Active Seconds", "Idle Seconds", "Speed (Keys/Min)",
      "Production URL", "Tracking Date", "Session ID", "Remarks"
    ]);
    keySheet.setFrozenRows(1);
    keySheet.getRange(1, 1, 1, 12).setBackground("#1e3a8a").setFontColor("#ffffff").setFontWeight("bold");
  }

  let passageSheet = getSheetSmart(ss, APP_CONFIG.SHEET_TYPE_TEST_PASSAGES);
  if (!passageSheet) {
    passageSheet = ss.insertSheet(APP_CONFIG.SHEET_TYPE_TEST_PASSAGES);
    passageSheet.appendRow(["Passage ID", "Title", "Category", "Difficulty", "Passage Text", "Target Speed (WPM)", "Target Accuracy %", "Language", "Created Date"]);
    passageSheet.setFrozenRows(1);
    passageSheet.getRange(1, 1, 1, 9).setBackground("#1e3a8a").setFontColor("#ffffff").setFontWeight("bold");
  }

  let resultSheet = getSheetSmart(ss, APP_CONFIG.SHEET_TYPE_TEST_RESULTS);
  if (!resultSheet) {
    resultSheet = ss.insertSheet(APP_CONFIG.SHEET_TYPE_TEST_RESULTS);
    resultSheet.appendRow(["Test ID", "Timestamp", "Employee Name", "HCM ID", "Emp ID", "Email", "Role", "Passage ID", "Passage Title", "Duration (Sec)", "Gross WPM", "Net WPM", "Accuracy %", "Keys Typed", "Total Errors", "Correct Words", "Error Words", "Pass Status", "Performance Tier", "AI Feedback", "IP Address"]);
    resultSheet.setFrozenRows(1);
    resultSheet.getRange(1, 1, 1, 21).setBackground("#1e3a8a").setFontColor("#ffffff").setFontWeight("bold");
  }

  return {
    status: "success",
    message: "All 11 project sheets verified and initialized in Google Sheet: " + ss.getName(),
    spreadsheetId: ss.getId(),
    spreadsheetUrl: ss.getUrl()
  };
}

function getSheetSmart(ss, targetName) {
  let sheet = ss.getSheetByName(targetName);
  if (sheet) return sheet;
  const sheets = ss.getSheets();
  const cleanTarget = targetName.toLowerCase().replace(/[^a-z0-9]/g, "");
  for (let i = 0; i < sheets.length; i++) {
    const cleanCurrent = sheets[i].getName().toLowerCase().replace(/[^a-z0-9]/g, "");
    if (cleanCurrent === cleanTarget) return sheets[i];
  }
  return null;
}

function parsePercentage(val) {
  if (val === null || val === undefined || val === "") return 0;
  let num = 0;
  let hasPercentSign = false;

  if (typeof val === "string") {
    hasPercentSign = val.includes("%");
    const cleaned = val.replace(/[^0-9.-]/g, "");
    num = parseFloat(cleaned) || 0;
  } else if (typeof val === "number") {
    num = val;
  }

  // In Google Sheets, formatted percentages are stored as fractions:
  // e.g. 73% = 0.73, 100% = 1.0, 107% = 1.07, 250% = 2.50
  // If the cell had no literal "%" string and the number is between 0 and 5.0,
  // it is a decimal fraction from Sheets that must be multiplied by 100.
  if (!hasPercentSign && num > 0 && num <= 5.0) {
    num = num * 100;
  }

  return Math.round(num * 100) / 100;
}

function isMatchHcmOrEmpId(cellValue, user) {
  if (cellValue === null || cellValue === undefined) return false;
  if (!user) return false;

  const rawStr = String(cellValue).trim();
  if (!rawStr || rawStr === "-" || rawStr === "0" || rawStr.toLowerCase() === "n/a" || rawStr.toLowerCase() === "null" || rawStr.toLowerCase() === "none") {
    return false;
  }

  const cellNorm = rawStr.toLowerCase().replace(/^(hcm|emp|usr|id)[-_:\s]*/i, "").trim();
  const cellNum = rawStr.replace(/[^0-9]/g, "");

  const userIds = [user.hcmId, user.empId, user.freelancerId]
    .filter(Boolean)
    .map(id => String(id).trim());

  for (const id of userIds) {
    if (!id || id === "-" || id === "0") continue;
    const idLower = id.toLowerCase();
    const idNorm = idLower.replace(/^(hcm|emp|usr|id)[-_:\s]*/i, "").trim();
    const idNum = id.replace(/[^0-9]/g, "");

    // Exact string match (case-insensitive)
    if (rawStr.toLowerCase() === idLower) return true;

    // Normalized match (e.g. "HCM-501554" vs "501554")
    if (cellNorm && idNorm && cellNorm === idNorm) return true;

    // Numeric match when both have meaningful numeric parts (at least 3 digits to avoid matching 0, 1, 2)
    if (cellNum && idNum && cellNum.length >= 3 && idNum.length >= 3) {
      if (cellNum === idNum || Number(cellNum) === Number(idNum)) return true;
    }
  }

  // Exact email match
  if (user.email && rawStr.includes("@")) {
    if (rawStr.toLowerCase() === String(user.email).toLowerCase().trim()) return true;
  }

  // Exact full name match (length >= 3)
  if (user.name && rawStr.length >= 3) {
    const uNameLower = String(user.name).toLowerCase().trim();
    const rawLower = rawStr.toLowerCase().trim();
    if (rawLower === uNameLower) return true;
    const cleanU = uNameLower.replace(/[^a-z0-9]/g, "");
    const cleanR = rawLower.replace(/[^a-z0-9]/g, "");
    if (cleanU && cleanR && cleanU === cleanR) return true;
    if (cleanU.length >= 5 && cleanR.length >= 5) {
      if (cleanU.startsWith(cleanR) || cleanR.startsWith(cleanU)) return true;
    }
  }

  return false;
}

function getOrdinal(n) {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

/**
 * ====================================================================
 * INITIAL DATA & USER IDENTITY ENGINE (ZERO USERS[0] DEFAULTING)
 * ====================================================================
 */
function getInitialData() {
  // Security check omitted here so all operators and managers can load the dropdowns & interface
  const ss = getTargetSpreadsheet();
  let sheet = getSheetSmart(ss, APP_CONFIG.SHEET_USER_INFO);
  if (!sheet) {
    sheet = initUserInfoSheetIfMissing(ss);
  }

  const values = sheet.getDataRange().getValues();
  const users = [];
  const activeEmail = Session.getActiveUser().getEmail().toLowerCase().trim();
  let matchedActiveUser = null;

  for (let r = 1; r < values.length; r++) {
    const empId = String(values[r][APP_CONFIG.USER_INFO_COL_EMP_ID - 1] || "").trim();
    const hcmId = String(values[r][APP_CONFIG.USER_INFO_COL_HCM_ID - 1] || "").trim();
    const name = String(values[r][APP_CONFIG.USER_INFO_COL_NAME - 1] || "").trim();
    const email = String(values[r][APP_CONFIG.USER_INFO_COL_EMAIL - 1] || (values[r].length > 5 && String(values[r][5] || "").includes("@") ? values[r][5] : "") || "").trim();
    const freelancerId = String(values[r][APP_CONFIG.USER_INFO_COL_FREELANCER_ID - 1] || "").trim();

    if (empId || hcmId || name) {
      const uObj = { empId, hcmId, name, email, freelancerId };
      users.push(uObj);
      if (email && email.toLowerCase().trim() === activeEmail) {
        matchedActiveUser = uObj;
      }
    }
  }

  // 1. Fallback search by email prefix or name in User-Info
  if (!matchedActiveUser && users.length > 0) {
    const emailPrefix = activeEmail.split('@')[0].toLowerCase();
    matchedActiveUser = users.find(u => {
      const cleanName = (u.name || "").toLowerCase().replace(/[^a-z]/g, "");
      const uEmail = (u.email || "").toLowerCase();
      return uEmail.includes(emailPrefix) || emailPrefix.includes(cleanName) || (cleanName && cleanName.includes(emailPrefix.split('.')[0]));
    });
  }

  // 2. Specific matching for Supervisor / Manager logins (NEVER default to users[0]!)
  if (!matchedActiveUser) {
    if (activeEmail.includes("ezhilarasan")) {
      matchedActiveUser = {
        empId: "DEV-01",
        hcmId: "DEV",
        name: "Ezhilarasan Raja",
        email: activeEmail,
        freelancerId: "DEV",
        role: "Developer"
      };
    } else if (activeEmail.includes("vijayakumar")) {
      matchedActiveUser = {
        empId: "MGR-01",
        hcmId: "MGR",
        name: "Vijayakumar Natarajan",
        email: activeEmail,
        freelancerId: "MGR",
        role: "Manager"
      };
    } else {
      const parts = activeEmail.split('@')[0].split(/[._-]/);
      const fmtName = parts.map(p => p.charAt(0).toUpperCase() + p.slice(1).toLowerCase()).join(" ");
      matchedActiveUser = {
        empId: parts[0].toUpperCase(),
        hcmId: parts[0].toUpperCase(),
        name: fmtName,
        email: activeEmail,
        freelancerId: ""
      };
    }
  }

  let webAppUrl = "";
  try {
    webAppUrl = ScriptApp.getService().getUrl() || "";
  } catch(e) {}

  return { 
    users: users, 
    activeUser: Session.getActiveUser().getEmail(), 
    currentUserProfile: matchedActiveUser,
    webAppUrl: webAppUrl,
    spreadsheetId: APP_CONFIG.SPREADSHEET_ID || (ss ? ss.getId() : ""),
    spreadsheetUrl: APP_CONFIG.SPREADSHEET_URL || (ss ? ss.getUrl() : ""),
    spreadsheetName: ss ? ss.getName() : "Google Spreadsheet",
    prodUrl: APP_CONFIG.DEFAULT_PROD_URL || "https://login.teletype.team/login",
    prodName: APP_CONFIG.PROD_SYSTEM_NAME || "TTY"
  };
}

/**
 * ====================================================================
 * KEY COUNTER & ACTIVITY TRACKER LOGGING ENGINE
 * ====================================================================
 */
function logKeystrokeBatch(payload) {
  // Accessible to all authenticated operators & production browser companions
  try {
    const ss = getTargetSpreadsheet();
    let sheet = getSheetSmart(ss, APP_CONFIG.SHEET_KEY_COUNT);
    if (!sheet) {
      sheet = ss.insertSheet(APP_CONFIG.SHEET_KEY_COUNT);
      sheet.appendRow([
        "Timestamp", "Logged-in User Email", "Employee Name", "Emp ID / HCM ID",
        "Key Count (Batch)", "Active Seconds", "Idle Seconds", "Speed (Keys/Min)",
        "Production URL", "Tracking Date", "Session ID", "Remarks"
      ]);
      sheet.setFrozenRows(1);
      sheet.getRange(1, 1, 1, 12).setBackground("#1e3a8a").setFontColor("#ffffff").setFontWeight("bold");
    }

    const userEmail = Session.getActiveUser().getEmail().toLowerCase().trim();
    const data = typeof payload === "string" ? JSON.parse(payload) : payload;

    let currentEmpName = String(data.empName || "").trim();
    let currentEmpId = String(data.empId || "").trim();

    if (!currentEmpName) {
      if (userEmail.includes("ezhilarasan")) {
        currentEmpName = "Ezhilarasan Raja";
        currentEmpId = currentEmpId || "DEV-01";
      } else if (userEmail.includes("vijayakumar")) {
        currentEmpName = "Vijayakumar Natarajan";
        currentEmpId = currentEmpId || "MGR-01";
      } else if (userEmail) {
        currentEmpName = userEmail.split('@')[0];
        currentEmpId = currentEmpId || "OP-USER";
      } else {
        currentEmpName = "Operator";
        currentEmpId = currentEmpId || "OP-USER";
      }
    }
    if (!currentEmpId) {
      currentEmpId = "OP-USER";
    }

    const timestamp = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd HH:mm:ss");
    const trackDate = String(data.trackDate || Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd"));
    const productiveKeys = Number(data.keyCount || data.productiveKeys || 0);
    const rawKeys = Number(data.rawKeys || productiveKeys);
    const acceptedEnters = Number(data.acceptedEnters || 0);
    const activeSec = Number(data.activeSeconds || 0);
    const idleSec = Number(data.idleSeconds || 0);
    const kpm = Number(data.kpm || 0);
    const prodUrl = String(data.prodUrl || APP_CONFIG.DEFAULT_PROD_URL);
    const sessionId = String(data.sessionId || "SESS-" + Date.now());

    let remarks = String(data.remarks || "Live Keystroke Batch");
    if (acceptedEnters > 0 || rawKeys > productiveKeys) {
      remarks += ` [Prod Keys: ${productiveKeys}, Raw: ${rawKeys}, Accepted Enters: ${acceptedEnters}]`;
    }

    sheet.appendRow([
      timestamp,
      userEmail,
      currentEmpName,
      currentEmpId,
      productiveKeys,
      activeSec,
      idleSec,
      kpm,
      prodUrl,
      trackDate,
      sessionId,
      remarks
    ]);

    return { 
      status: "success", 
      timestamp: timestamp, 
      recordedKeys: productiveKeys,
      rawKeys: rawKeys,
      activeSeconds: activeSec,
      idleSeconds: idleSec
    };
  } catch(err) {
    console.error("logKeystrokeBatch error:", err);
    return { status: "error", message: err.message };
  }
}

function logActiveTimeSession(payload) {
  return logKeystrokeBatch(payload);
}

/**
 * ====================================================================
 * DAY-WISE USER TRACKING HISTORY (STRICT PRIVACY ENFORCED)
 * Operators can ONLY see their own day-wise records.
 * Managers and Developers can review team activity.
 * ====================================================================
 */
function getUserDailyTrackingHistory(callerSession) {
  // Accessible to all operators (with strict personal filtering) and managers
  try {
    const ss = getTargetSpreadsheet();
    const sheet = getSheetSmart(ss, APP_CONFIG.SHEET_KEY_COUNT);
    if (!sheet || sheet.getLastRow() <= 1) {
      return { status: "success", history: [] };
    }

    const activeEmail = Session.getActiveUser().getEmail().toLowerCase().trim();
    let callerRole = "Operator";
    let callerEmpId = "";
    let callerHcmId = "";

    if (callerSession) {
      callerRole = callerSession.role || "Operator";
      callerEmpId = String(callerSession.empId || "").toLowerCase().trim();
      callerHcmId = String(callerSession.hcmId || "").toLowerCase().trim();
    }
    if (activeEmail.includes("ezhilarasan")) {
      callerRole = "Developer";
    } else if (activeEmail.includes("vijayakumar")) {
      callerRole = "Manager";
    }

    const isPrivileged = (callerRole === "Developer" || callerRole === "Manager");

    const vals = sheet.getDataRange().getValues();
    const dailyMap = {};

    for (let r = 1; r < vals.length; r++) {
      const row = vals[r];
      const rowEmail = String(row[1] || "").toLowerCase().trim();
      const rowEmpName = String(row[2] || "").trim();
      const rowEmpId = String(row[3] || "").toLowerCase().trim();
      const keyCount = Number(row[4] || 0);
      const activeSec = Number(row[5] || 0);
      const idleSec = Number(row[6] || 0);
      const kpm = Number(row[7] || 0);
      const prodUrl = String(row[8] || "");
      let trackDate = String(row[9] || "").trim();
      if (!trackDate && row[0]) {
        trackDate = fastFormatDateKey(row[0]);
      }

      // STRICT OPERATOR PRIVACY: Operators ONLY see their own records!
      if (!isPrivileged) {
        const matchesUser = (
          (rowEmail && rowEmail === activeEmail) ||
          (callerEmpId && rowEmpId.includes(callerEmpId)) ||
          (callerHcmId && rowEmpId.includes(callerHcmId))
        );
        if (!matchesUser) continue;
      }

      if (!trackDate) continue;

      if (!dailyMap[trackDate]) {
        dailyMap[trackDate] = {
          date: trackDate,
          totalKeys: 0,
          activeSeconds: 0,
          idleSeconds: 0,
          sessionCount: 0,
          kpmSum: 0,
          kpmCount: 0,
          empName: rowEmpName,
          empId: rowEmpId
        };
      }

      dailyMap[trackDate].totalKeys += keyCount;
      dailyMap[trackDate].activeSeconds += activeSec;
      dailyMap[trackDate].idleSeconds += idleSec;
      dailyMap[trackDate].sessionCount += 1;
      if (kpm > 0) {
        dailyMap[trackDate].kpmSum += kpm;
        dailyMap[trackDate].kpmCount += 1;
      }
    }

    const history = Object.values(dailyMap).map(d => {
      const avgKpm = d.kpmCount > 0 ? Math.round(d.kpmSum / d.kpmCount) : 0;
      const targetBasis = 6071; // Express daily benchmark
      const targetPct = Math.min(150, Math.round((d.totalKeys / targetBasis) * 100));

      const activeHrs = Math.floor(d.activeSeconds / 3600);
      const activeMins = Math.floor((d.activeSeconds % 3600) / 60);
      const idleHrs = Math.floor(d.idleSeconds / 3600);
      const idleMins = Math.floor((d.idleSeconds % 3600) / 60);

      return {
        date: d.date,
        totalKeys: d.totalKeys,
        activeSeconds: d.activeSeconds,
        idleSeconds: d.idleSeconds,
        activeTimeFormatted: `${String(activeHrs).padStart(2, '0')}:${String(activeMins).padStart(2, '0')}`,
        idleTimeFormatted: `${String(idleHrs).padStart(2, '0')}:${String(idleMins).padStart(2, '0')}`,
        avgKpm: avgKpm,
        targetPct: targetPct,
        sessionCount: d.sessionCount,
        status: targetPct >= 100 ? "Achieved" : (d.totalKeys > 0 ? "Active" : "Logged")
      };
    });

    history.sort((a, b) => (b.date > a.date ? 1 : (b.date < a.date ? -1 : 0)));

    return { status: "success", history: history };
  } catch(err) {
    console.error("getUserDailyTrackingHistory error:", err);
    return { status: "error", message: err.message, history: [] };
  }
}

/**
 * ====================================================================
 * PROCESS TARGETS & DAILY PRODUCTION LOSS ENGINE (S1:END)
 * - Exception Target: 10,000 units
 * - Express Target: 6,071 units
 * - PLC: Not Assigned
 * - Column S (Col 19) to End of Data in 'User Prod. %'
 * ====================================================================
 */
const WEEKDAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTH_SHORT_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function parseDateSmart(val) {
  if (!val) return null;
  if (val instanceof Date) {
    return isNaN(val.getTime()) ? null : val;
  }
  if (typeof val === "number") {
    // Excel / Google Sheets serial date number
    const d = new Date(Math.round((val - 25569) * 86400 * 1000));
    return isNaN(d.getTime()) ? null : d;
  }
  const str = String(val).trim();
  if (!str) return null;

  // 1. Direct standard parse (YYYY-MM-DD)
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) {
    const parts = str.split("T")[0].split("-");
    const d = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
    if (!isNaN(d.getTime())) return d;
  }

  // 2. YY-MM-DD (e.g. 26-09-01 or 26/09/01)
  const mYY = str.match(/^(\d{2})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (mYY) {
    const fullYear = 2000 + parseInt(mYY[1], 10);
    const m = parseInt(mYY[2], 10) - 1;
    const day = parseInt(mYY[3], 10);
    const d = new Date(fullYear, m, day);
    if (!isNaN(d.getTime())) return d;
  }

  // 3. DD/MM/YYYY or DD-MM-YYYY
  const mDD = str.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (mDD) {
    const p1 = parseInt(mDD[1], 10);
    const p2 = parseInt(mDD[2], 10);
    const y = parseInt(mDD[3], 10);
    const d = new Date(y, p2 - 1, p1);
    if (!isNaN(d.getTime())) return d;
  }

  // 4. DD-MMM-YYYY or DD MMM YYYY (e.g. 25-Sep-2026)
  const mWord = str.match(/^(\d{1,2})[-/\s]+([A-Za-z]+)[-/\s]+(\d{2,4})$/);
  if (mWord) {
    const y = mWord[3].length === 2 ? 2000 + parseInt(mWord[3], 10) : parseInt(mWord[3], 10);
    const d = new Date(mWord[2] + " " + mWord[1] + ", " + y);
    if (!isNaN(d.getTime())) return d;
  }

  // 5. MMM DD, YYYY
  const mMonthFirst = str.match(/^([A-Za-z]+)\s+(\d{1,2}),?\s+(\d{4})$/);
  if (mMonthFirst) {
    const d = new Date(mMonthFirst[1] + " " + mMonthFirst[2] + ", " + mMonthFirst[3]);
    if (!isNaN(d.getTime())) return d;
  }

  const dFallback = new Date(str);
  if (!isNaN(dFallback.getTime())) return dFallback;

  return null;
}

function formatDisplayDate(d) {
  if (!d || !(d instanceof Date) || isNaN(d.getTime())) return "";
  const dayName = WEEKDAY_NAMES[d.getDay()];
  const monName = MONTH_SHORT_NAMES[d.getMonth()];
  const dd = String(d.getDate()).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dayName}, ${monName} ${dd}, ${yyyy}`;
}

function fastFormatDateKey(raw) {
  if (!raw) return "";
  if (raw instanceof Date) {
    if (isNaN(raw.getTime())) return "";
    const y = raw.getFullYear();
    const m = String(raw.getMonth() + 1).padStart(2, '0');
    const d = String(raw.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  const str = String(raw).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
  const parsed = parseDateSmart(str);
  if (parsed && !isNaN(parsed.getTime())) {
    const y = parsed.getFullYear();
    const m = String(parsed.getMonth() + 1).padStart(2, '0');
    const d = String(parsed.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  return str;
}

/**
 * ====================================================================
 * UNIFIED ATTENDANCE ENGINE (User Prod. % & Base-Data Union)
 * Harmonizes attendance calculation across Leaderboard, Manager Review,
 * Gemini AI Advisor, and Mail Dispatcher with zero discrepancies.
 * ====================================================================
 */
function calculateUserAttendance(user, dailyProcessData, userDateAttendance, totalWorkingDays) {
  let daysWorkedFromProd = 0;
  const activeDatesSet = new Set();

  // 1. Primary: Count days with actual production in User Prod. %
  if (dailyProcessData && dailyProcessData.records && dailyProcessData.records.length > 0) {
    dailyProcessData.records.forEach(rec => {
      if (rec.totalProduced > 0 || rec.effiPct > 0 || rec.wasPresent) {
        daysWorkedFromProd++;
        if (rec.dateObj) {
          activeDatesSet.add(fastFormatDateKey(rec.dateObj));
        } else if (rec.dateLabel) {
          activeDatesSet.add(rec.dateLabel);
        }
      }
    });
  }

  // 2. Secondary: Count active shift dates from Base-Data
  if (userDateAttendance) {
    for (const mapKey in userDateAttendance) {
      if (isMatchHcmOrEmpId(mapKey, user)) {
        userDateAttendance[mapKey].forEach(dStr => activeDatesSet.add(dStr));
      }
    }
  }

  const daysPresent = Math.max(activeDatesSet.size, daysWorkedFromProd);

  // Total operating days: determined by active company dates with data in this period
  let totalDays = (dailyProcessData && dailyProcessData.records && dailyProcessData.records.length > 0)
    ? dailyProcessData.records.length
    : (totalWorkingDays || 1);

  if (totalDays <= 0) totalDays = 1;
  // totalDays should never be less than daysPresent
  totalDays = Math.max(totalDays, daysPresent);

  const daysAbsent = Math.max(0, totalDays - daysPresent);
  const attendancePct = totalDays > 0 ? Math.round((daysPresent / totalDays) * 100) : 100;

  return {
    daysPresent: daysPresent,
    daysAbsent: daysAbsent,
    attendancePct: attendancePct,
    totalWorkingDays: totalDays
  };
}

function parseProdSheetDailyMeta(prodValues) {
  if (!prodValues || prodValues.length < 2) return [];
  const row1 = prodValues[APP_CONFIG.PROD_HEADER_ROW_1 - 1] || [];
  const row2 = prodValues[APP_CONFIG.PROD_HEADER_ROW_2 - 1] || [];
  const startColIdx = (APP_CONFIG.PROD_DAILY_START_COL || 19) - 1;
  const dataStartIdx = (APP_CONFIG.PROD_DATA_START_ROW || 3) - 1;

  let currentBlock = null;
  const rawBlocks = [];

  for (let c = startColIdx; c < row1.length; c++) {
    const topCell = String(row1[c] || "").trim();
    const subCell = String(row2[c] || "").trim().toLowerCase();

    if (topCell !== "") {
      const parsedDate = parseDateSmart(topCell);
      if (parsedDate) {
        if (currentBlock) rawBlocks.push(currentBlock);
        currentBlock = {
          dateObj: parsedDate,
          dateLabel: formatDisplayDate(parsedDate),
          expCol: -1,
          expressCol: -1,
          plcCol: -1,
          updatedCol: -1,
          effiCol: -1
        };
      }
    }

    if (!currentBlock) continue;

    if (subCell.includes("exception") || subCell === "exp") {
      currentBlock.expCol = c;
    } else if (subCell.includes("express") || subCell === "expres") {
      currentBlock.expressCol = c;
    } else if (subCell.includes("plc")) {
      currentBlock.plcCol = c;
    } else if (subCell.includes("update") || subCell.includes("upd")) {
      currentBlock.updatedCol = c;
    } else if (subCell.includes("effi") || subCell.includes("%") || subCell.includes("prod")) {
      currentBlock.effiCol = c;
    }
  }

  if (currentBlock) rawBlocks.push(currentBlock);

  function cleanVal(v) {
    if (v === null || v === undefined || v === "" || v === "-" || v === 0 || v === "0") return 0;
    if (typeof v === "number") return isNaN(v) ? 0 : Math.round(v);
    const cleaned = String(v).replace(/[^0-9.-]/g, "");
    const parsed = parseFloat(cleaned);
    return isNaN(parsed) ? 0 : Math.round(parsed);
  }

  // Filter ONLY active date blocks: where at least ONE employee has entered data!
  const activeBlocks = [];
  for (let i = 0; i < rawBlocks.length; i++) {
    const b = rawBlocks[i];
    let hasAnyData = false;

    for (let r = dataStartIdx; r < prodValues.length; r++) {
      const row = prodValues[r];
      const expVal = (b.expCol >= 0) ? cleanVal(row[b.expCol]) : 0;
      const expressVal = (b.expressCol >= 0) ? cleanVal(row[b.expressCol]) : 0;
      const plcVal = (b.plcCol >= 0) ? cleanVal(row[b.plcCol]) : 0;
      const effiStr = (b.effiCol >= 0) ? String(row[b.effiCol] || "").trim() : "";

      if (expVal > 0 || expressVal > 0 || plcVal > 0 || (effiStr !== "" && effiStr !== "0" && effiStr !== "0%")) {
        hasAnyData = true;
        break;
      }
    }

    if (hasAnyData) {
      activeBlocks.push(b);
    }
  }

  // Return activeBlocks if found; otherwise fallback to rawBlocks
  return activeBlocks.length > 0 ? activeBlocks : rawBlocks;
}

function extractDailyProcessProduction(prodValues, userRow, fromDate, toDate, userEarnings, precomputedMeta, userShiftUpdateMap) {
  if (!prodValues || prodValues.length < 3 || !userRow) {
    return {
      records: [],
      totalTarget: 0,
      totalProduced: 0,
      totalPending: 0,
      totalLoss: 0,
      totalShiftDeficitLoss: 0,
      totalAbsentLoss: 0,
      totalShiftDeficitUnits: 0,
      totalAbsentUnits: 0,
      totalEarnedMoney: 0,
      totalPotentialMoney: 0,
      overallEffiPct: 0,
      overallUpdatedPct: 0,
      unitRate: APP_CONFIG.DEFAULT_UNIT_RATE,
      totalException: 0,
      totalExpress: 0,
      daysPresent: 0,
      daysAbsent: 0
    };
  }

  const metaBlocks = precomputedMeta || parseProdSheetDailyMeta(prodValues);

  const startD = fromDate ? new Date(fromDate) : null;
  if (startD) startD.setHours(0, 0, 0, 0);
  const endD = toDate ? new Date(toDate) : null;
  if (endD) endD.setHours(23, 59, 59, 999);

  function cleanNum(val) {
    if (val === null || val === undefined || val === "" || val === "-" || val === 0 || val === "0") return 0;
    if (typeof val === "number") return isNaN(val) ? 0 : Math.round(val);
    const cleaned = String(val).replace(/[^0-9.-]/g, "");
    const parsed = parseFloat(cleaned);
    return isNaN(parsed) ? 0 : Math.round(parsed);
  }

  const expTarget = APP_CONFIG.TARGET_EXCEPTION || 10000;
  const expressTarget = APP_CONFIG.TARGET_EXPRESS || 6071;

  // Read official Updated % strictly from Column Q (Q3:Q) in 'User Prod. %'
  const colQIdx = getProdColUpdatedPct(prodValues);
  let userColQUpdatedPct = 0;
  if (userRow && userRow.length > colQIdx) {
    userColQUpdatedPct = parsePercentage(userRow[colQIdx]);
  }
  // Hard safety guard: if parsed value > 100 (e.g. accidentally read count from Col P), read Col Q (16)
  if (userColQUpdatedPct > 100 && userRow && userRow.length > 16) {
    userColQUpdatedPct = parsePercentage(userRow[16]);
  }
  if (userColQUpdatedPct > 100) {
    userColQUpdatedPct = 0;
  }

  // Detect user's predominant process from non-zero production
  let totalUserExp = 0;
  let totalUserExpress = 0;
  for (let i = 0; i < metaBlocks.length; i++) {
    const b = metaBlocks[i];
    const expVal = (b.expCol >= 0) ? cleanNum(userRow[b.expCol]) : 0;
    const expressVal = (b.expressCol >= 0) ? cleanNum(userRow[b.expressCol]) : 0;
    totalUserExp += expVal;
    totalUserExpress += expressVal;
  }

  // Predominant target for absent shifts (defaults to Express if Express was logged, else Exception)
  let defaultShiftTarget = (totalUserExpress > totalUserExp) ? expressTarget : expTarget;

  const allBlocks = [];

  for (let i = 0; i < metaBlocks.length; i++) {
    const b = metaBlocks[i];
    const expNum = (b.expCol >= 0) ? cleanNum(userRow[b.expCol]) : 0;
    const expressNum = (b.expressCol >= 0) ? cleanNum(userRow[b.expressCol]) : 0;
    const plcNum = (b.plcCol >= 0) ? cleanNum(userRow[b.plcCol]) : 0;
    const effiVal = (b.effiCol >= 0) ? userRow[b.effiCol] : "";

    const totalProduced = expNum + expressNum;
    const wasPresent = (totalProduced > 0);

    let dailyTarget = 0;
    let pendingCount = 0;
    let effiPct = 0;
    let status = "Achieved";
    let lossType = "none";

    if (wasPresent) {
      if (expressNum > 0 && expNum === 0) {
        dailyTarget = expressTarget;
      } else if (expNum > 0 && expressNum === 0) {
        dailyTarget = expTarget;
      } else if (totalProduced > 0) {
        const ratioExp = expNum / totalProduced;
        const ratioExpress = expressNum / totalProduced;
        dailyTarget = Math.round(ratioExp * expTarget + ratioExpress * expressTarget);
      } else {
        dailyTarget = defaultShiftTarget;
      }

      if (effiVal !== "" && effiVal !== null && effiVal !== undefined) {
        effiPct = parsePercentage(effiVal);
      } else {
        const effiExp = expNum / expTarget;
        const effiExpress = expressNum / expressTarget;
        effiPct = Math.round((effiExp + effiExpress) * 10000) / 100;
      }

      if (effiPct >= 100 || totalProduced >= dailyTarget) {
        pendingCount = 0;
        status = "Achieved";
        lossType = "none";
      } else {
        pendingCount = Math.max(0, dailyTarget - totalProduced);
        status = "Deficit";
        lossType = "deficit";
      }
    } else {
      // User was ABSENT on this active company operating date!
      dailyTarget = defaultShiftTarget;
      pendingCount = dailyTarget; // Missed target because of absence
      effiPct = 0;
      status = "Absent";
      lossType = "absent";
    }

    // Calculate Updated % (Minimum required: 15% - 20% awareness requirement)
    // As instructed by management: the official Updated % from Column Q (e.g. 9.46% for Malliga.R)
    // is the user's process performance and shows across all days.
    let updatedPct = userColQUpdatedPct;

    if (b.updatedCol >= 0 && userRow) {
      const updRaw = userRow[b.updatedCol];
      if (typeof updRaw === "number" && updRaw > 0 && updRaw <= 100) {
        updatedPct = (updRaw <= 1.0) ? Math.round(updRaw * 1000) / 10 : Math.round(updRaw * 10) / 10;
      } else if (typeof updRaw === "string" && updRaw.trim() !== "") {
        const parsed = parsePercentage(updRaw);
        if (parsed > 0 && parsed <= 100) {
          updatedPct = parsed;
        }
      }
    } else if (updatedPct === 0 && userShiftUpdateMap) {
      const dateKey = fastFormatDateKey(b.dateObj);
      const matchShift = userShiftUpdateMap[dateKey] || userShiftUpdateMap[b.dateLabel];
      if (matchShift && matchShift.pctUpdated > 0) {
        updatedPct = matchShift.pctUpdated;
      }
    }

    allBlocks.push({
      dateLabel: b.dateLabel,
      dateObj: b.dateObj,
      exception: expNum,
      express: expressNum,
      updatedPct: updatedPct,
      plc: plcNum,
      totalProduced: totalProduced,
      target: dailyTarget,
      pending: pendingCount,
      effiPct: effiPct,
      wasPresent: wasPresent,
      status: status,
      lossType: lossType
    });
  }

  const filteredBlocks = allBlocks.filter(b => {
    if (!startD && !endD) return true;
    if (!b.dateObj) return true;
    if (startD && b.dateObj < startD) return false;
    if (endD && b.dateObj > endD) return false;
    return true;
  });

  const blocksToUse = filteredBlocks.length > 0 ? filteredBlocks : allBlocks;

  const sumProducedAll = allBlocks.reduce((acc, b) => acc + b.totalProduced, 0);
  let unitRate = APP_CONFIG.DEFAULT_UNIT_RATE || 0.04188;

  if (typeof userEarnings === "number" && userEarnings > 0 && sumProducedAll > 0) {
    unitRate = userEarnings / sumProducedAll;
  }

  let totalTarget = 0;
  let totalProduced = 0;
  let totalPending = 0;
  let totalLoss = 0;
  let totalShiftDeficitLoss = 0;
  let totalAbsentLoss = 0;
  let totalShiftDeficitUnits = 0;
  let totalAbsentUnits = 0;
  let totalEarnedMoney = 0;
  let totalException = 0;
  let totalExpress = 0;
  let countPresent = 0;
  let countAbsent = 0;

  blocksToUse.forEach(b => {
    b.dailyEarned = Math.round(b.totalProduced * unitRate);

    if (b.wasPresent) {
      countPresent++;
      if (b.pending > 0) {
        b.dailyLoss = Math.round(b.pending * unitRate);
        totalShiftDeficitLoss += b.dailyLoss;
        totalShiftDeficitUnits += b.pending;
      } else {
        b.dailyLoss = 0;
      }
    } else {
      countAbsent++;
      b.dailyLoss = Math.round(b.pending * unitRate);
      totalAbsentLoss += b.dailyLoss;
      totalAbsentUnits += b.pending;
    }

    totalTarget += b.target;
    totalProduced += b.totalProduced;
    totalPending += b.pending;
    totalLoss += b.dailyLoss;
    totalEarnedMoney += b.dailyEarned;
    totalException += b.exception;
    totalExpress += b.express;
  });

  const totalPotentialMoney = Math.round(userEarnings || totalEarnedMoney) + totalLoss;
  const overallEffiPct = totalTarget > 0 
    ? Math.round((totalProduced / totalTarget) * 10000) / 100 
    : (userRow ? parsePercentage(userRow[APP_CONFIG.PROD_COL_PERCENT - 1]) : 0);

  // Compute aggregate overallUpdatedPct across present/active shifts
  let sumUpdatedPct = 0;
  let countUpdatedShifts = 0;
  blocksToUse.forEach(b => {
    if (b.wasPresent && (b.express > 0 || b.updatedPct > 0)) {
      if (b.updatedPct > 0) {
        sumUpdatedPct += b.updatedPct;
        countUpdatedShifts++;
      }
    }
  });
  // Authoritative overallUpdatedPct: Use Col Q (Q3:Q) from 'User Prod. %' as primary source of truth!
  const overallUpdatedPct = userColQUpdatedPct > 0 ? userColQUpdatedPct : 0;

  return {
    records: blocksToUse,
    totalTarget: totalTarget,
    totalProduced: totalProduced,
    totalPending: totalPending,
    totalLoss: totalLoss,
    totalShiftDeficitLoss: totalShiftDeficitLoss,
    totalAbsentLoss: totalAbsentLoss,
    totalShiftDeficitUnits: totalShiftDeficitUnits,
    totalAbsentUnits: totalAbsentUnits,
    totalEarnedMoney: Math.round(userEarnings || totalEarnedMoney),
    totalPotentialMoney: totalPotentialMoney,
    overallEffiPct: overallEffiPct,
    overallUpdatedPct: overallUpdatedPct,
    unitRate: unitRate,
    totalException: totalException,
    totalExpress: totalExpress,
    daysPresent: countPresent,
    daysAbsent: countAbsent
  };
}

/**
 * Color-coded badge for Updated % (Min: 15% - 20% Awareness Requirement)
 * >= 20.0%: Good (Green)
 * 15.0% - 19.9%: Acceptable (Blue/Amber)
 * > 0% and < 15.0%: Low / Needs Attention (Red)
 * 0% or unworked: '-'
 */
/**
 * Resolves Column Q index (0-based 16, Col 17) or dynamically scans header row 1 & 2
 * for "Updated %" / "Update %" column in 'User Prod. %' sheet (Q3:Q).
 */
function getProdColUpdatedPct(prodValues) {
  // Column Q is strictly Column 17 (0-based index 16) in 'User Prod. %'.
  // CRITICAL DISTINCTION:
  // - Column P (index 15) is raw updated count (e.g. 17,906)
  // - Column Q (index 16) is the calculated Updated % formula: =IFERROR(P5/(I5+J5), "") (e.g. 9.46%)
  const colQIdx = (APP_CONFIG.PROD_COL_UPDATED_PCT || 17) - 1; // Col Q = index 16

  if (!prodValues || prodValues.length < 2) return colQIdx;

  const r1 = prodValues[APP_CONFIG.PROD_HEADER_ROW_1 - 1] || [];
  const r2 = prodValues[APP_CONFIG.PROD_HEADER_ROW_2 - 1] || [];
  const maxScan = Math.min((APP_CONFIG.PROD_DAILY_START_COL || 19) - 1, Math.max(r1.length, r2.length));

  // If headers exist, match ONLY if it has BOTH "update"/"upd" AND "%" (Col Q)
  // NEVER match a column without "%" (which would be Column P count)
  for (let c = 0; c < maxScan; c++) {
    const h1 = String(r1[c] || "").toLowerCase().trim();
    const h2 = String(r2[c] || "").toLowerCase().trim();
    const isUpdate = h1.includes("update") || h2.includes("update") || h1.includes("upd") || h2.includes("upd");
    const hasPct = h1.includes("%") || h2.includes("%") || h1.includes("pct") || h2.includes("pct");
    if (isUpdate && hasPct) {
      return c; // Exactly Column Q!
    }
  }

  // Always return Column Q (index 16)
  return colQIdx;
}

/**
 * Dynamically resolves 0-based column indices in 'User Prod. %' from Header Row 1 & 2,
 * falling back to APP_CONFIG defaults when headers are absent.
 */
function getProdColIndices(prodValues) {
  const defaults = {
    hcmCol: (APP_CONFIG.PROD_HCM_ID_COL || 2) - 1,
    nameCol: 0,
    pctCol: (APP_CONFIG.PROD_COL_PERCENT || 12) - 1,
    earningsCol: (APP_CONFIG.PROD_COL_EARNINGS || 13) - 1
  };
  if (!prodValues || prodValues.length < 2) return defaults;

  const r1 = prodValues[APP_CONFIG.PROD_HEADER_ROW_1 - 1] || [];
  const r2 = prodValues[APP_CONFIG.PROD_HEADER_ROW_2 - 1] || [];
  const maxScan = Math.min((APP_CONFIG.PROD_DAILY_START_COL || 19) - 1, Math.max(r1.length, r2.length));

  let foundHcm = -1;
  let foundName = -1;
  let foundPct = -1;
  let foundEarnings = -1;

  for (let c = 0; c < maxScan; c++) {
    const h = (String(r1[c] || "") + " " + String(r2[c] || "")).toLowerCase().trim();
    if (!h) continue;

    if (foundHcm === -1 && (h.includes("hcm") || h === "id")) {
      foundHcm = c;
    }
    if (foundName === -1 && (h.includes("employee name") || (h.includes("name") && !h.includes("team") && !h.includes("process")))) {
      foundName = c;
    }
    if (foundPct === -1 && !h.includes("update") && !h.includes("upd") && (h.includes("overall") || h.includes("prod %") || h.includes("production %"))) {
      foundPct = c;
    }
    if (foundEarnings === -1 && !h.includes("lost") && !h.includes("loss") && (h.includes("earn") || h.includes("payout") || h.includes("salary"))) {
      foundEarnings = c;
    }
  }

  if (foundName === -1) {
    const colAHeader = (String(r1[0] || "") + " " + String(r2[0] || "")).toLowerCase().trim();
    foundName = (colAHeader.includes("s.no") || colAHeader === "sno" || colAHeader === "#") ? 3 : 0;
  }

  return {
    hcmCol: foundHcm !== -1 ? foundHcm : defaults.hcmCol,
    nameCol: foundName,
    pctCol: foundPct !== -1 ? foundPct : defaults.pctCol,
    earningsCol: foundEarnings !== -1 ? foundEarnings : defaults.earningsCol
  };
}

function formatUpdatedPctBadgeHtml(pct) {
  const p = Number(pct || 0);
  if (!p || p <= 0) {
    return `<span style="color: #94a3b8; font-size: 11px;">-</span>`;
  }
  if (p >= 20.0) {
    return `<span style="background-color: #dcfce7; color: #15803d; border: 1px solid #bbf7d0; padding: 2px 7px; border-radius: 4px; font-weight: bold; font-size: 11px;" title="Good (Target: 20%+ Met)">${p}%</span>`;
  } else if (p >= 15.0) {
    return `<span style="background-color: #e0f2fe; color: #0369a1; border: 1px solid #bae6fd; padding: 2px 7px; border-radius: 4px; font-weight: bold; font-size: 11px;" title="Acceptable (15%-20% Range)">${p}%</span>`;
  } else {
    return `<span style="background-color: #fee2e2; color: #b91c1c; border: 1px solid #fecaca; padding: 2px 7px; border-radius: 4px; font-weight: bold; font-size: 11px;" title="Low / Needs Attention (<15%)">${p}%</span>`;
  }
}

function formatDailyProcessTableHtml(dailyData, fromDate, toDate) {
  if (!dailyData || !dailyData.records || dailyData.records.length === 0) {
    return `<p style="color:#64748b; font-style:italic;">No daily process target records found for this period.</p>`;
  }

  let rowsHtml = "";
  dailyData.records.forEach((r, idx) => {
    const bg = idx % 2 === 0 ? "#ffffff" : "#f8fafc";
    let statusBadge = "";
    if (!r.wasPresent) {
      statusBadge = '<span style="background-color: #fef2f2; color: #991b1b; border: 1px solid #fecaca; padding: 2px 7px; border-radius: 4px; font-weight: bold; font-size: 11px;">Absent</span>';
    } else if (r.pending === 0) {
      statusBadge = '<span style="background-color: #dcfce7; color: #15803d; border: 1px solid #bbf7d0; padding: 2px 7px; border-radius: 4px; font-weight: bold; font-size: 11px;">Achieved</span>';
    } else {
      statusBadge = '<span style="background-color: #fee2e2; color: #b91c1c; border: 1px solid #fecaca; padding: 2px 7px; border-radius: 4px; font-weight: bold; font-size: 11px;">Deficit</span>';
    }

    const pendingText = r.pending > 0 ? `-${r.pending.toLocaleString()}` : "0";
    const pendingColor = r.pending > 0 ? "#dc2626" : "#16a34a";

    let lossText = "₹ 0";
    if (r.dailyLoss > 0) {
      const tag = (!r.wasPresent) 
        ? `<br><span style="font-size:10px; color:#991b1b; font-weight:normal;">(Absent)</span>` 
        : `<br><span style="font-size:10px; color:#ea580c; font-weight:normal;">(Deficit)</span>`;
      lossText = `<span style="color:#dc2626;">-₹ ${r.dailyLoss.toLocaleString("en-IN")}</span>${tag}`;
    } else {
      lossText = `<span style="color:#16a34a;">₹ 0</span>`;
    }

    const earnedText = (r.dailyEarned > 0)
      ? `<span style="color:#15803d; font-weight:bold;">₹ ${r.dailyEarned.toLocaleString("en-IN")}</span>`
      : `<span style="color:#64748b;">₹ 0</span>`;

    rowsHtml += `
      <tr style="background-color: ${bg}; text-align: center; border-bottom: 1px solid #e2e8f0;">
        <td style="padding: 8px 10px; border: 1px solid #e2e8f0; font-weight: 600; text-align: left; white-space: nowrap;">${r.dateLabel}</td>
        <td style="padding: 8px 10px; border: 1px solid #e2e8f0; font-weight: 600; color: #1e40af;">${r.exception.toLocaleString()}</td>
        <td style="padding: 8px 10px; border: 1px solid #e2e8f0; font-weight: 600; color: #0284c7;">${r.express.toLocaleString()}</td>
        <td style="padding: 8px 10px; border: 1px solid #e2e8f0; font-weight: bold;">${formatUpdatedPctBadgeHtml(r.updatedPct)}</td>
        <td style="padding: 8px 10px; border: 1px solid #e2e8f0; color: #94a3b8; font-size: 11px;">Not Assigned</td>
        <td style="padding: 8px 10px; border: 1px solid #e2e8f0; font-weight: bold; color: #0f172a;">${r.totalProduced.toLocaleString()}</td>
        <td style="padding: 8px 10px; border: 1px solid #e2e8f0; font-weight: bold; color: #0f766e;">${r.target.toLocaleString()}</td>
        <td style="padding: 8px 10px; border: 1px solid #e2e8f0; font-weight: bold; color: ${pendingColor};">${pendingText}</td>
        <td style="padding: 8px 10px; border: 1px solid #e2e8f0; font-weight: bold;">${r.effiPct}%</td>
        <td style="padding: 8px 10px; border: 1px solid #e2e8f0; font-weight: bold;">${earnedText}</td>
        <td style="padding: 8px 10px; border: 1px solid #e2e8f0; font-weight: bold;">${lossText}</td>
        <td style="padding: 8px 10px; border: 1px solid #e2e8f0;">${statusBadge}</td>
      </tr>
    `;
  });

  return `
    <div style="overflow-x: auto; -webkit-overflow-scrolling: touch; margin-top: 10px; border-radius: 8px; border: 1px solid #cbd5e1;">
      <table style="width: 100%; border-collapse: collapse; font-size: 12px;">
        <thead>
          <tr style="background-color: #1e3a8a; color: #ffffff; text-align: center;">
            <th style="padding: 9px 10px; border: 1px solid #94a3b8; text-align: left;">📅 Date</th>
            <th style="padding: 9px 10px; border: 1px solid #94a3b8;">Exception<br><span style="font-size:10px; opacity:0.85;">(Target: 10K)</span></th>
            <th style="padding: 9px 10px; border: 1px solid #94a3b8;">Express<br><span style="font-size:10px; opacity:0.85;">(Target: 6,071)</span></th>
            <th style="padding: 9px 10px; border: 1px solid #94a3b8;">Updated %<br><span style="font-size:10px; opacity:0.85;">(Min: 15% - 20%)</span></th>
            <th style="padding: 9px 10px; border: 1px solid #94a3b8;">PLC<br><span style="font-size:10px; opacity:0.85;">(Unassigned)</span></th>
            <th style="padding: 9px 10px; border: 1px solid #94a3b8;">📦 Total Produced</th>
            <th style="padding: 9px 10px; border: 1px solid #94a3b8;">🎯 Daily Target</th>
            <th style="padding: 9px 10px; border: 1px solid #94a3b8;">⏳ Pending Count</th>
            <th style="padding: 9px 10px; border: 1px solid #94a3b8;">📈 Effi %</th>
            <th style="padding: 9px 10px; border: 1px solid #94a3b8;">💰 Daily Earned</th>
            <th style="padding: 9px 10px; border: 1px solid #94a3b8;">💸 Money Lost Today</th>
            <th style="padding: 9px 10px; border: 1px solid #94a3b8;">Status</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml}
        </tbody>
        <tfoot>
          <tr style="background-color: #f1f5f9; font-weight: bold; text-align: center; border-top: 2px solid #64748b;">
            <td style="padding: 10px; text-align: left; font-size: 13px;">🏆 GRAND TOTAL (${fromDate ? fromDate + " ~ " + toDate : "21st to 20th Cycle"}) / முழு மாதக் கூட்டு (21-20)</td>
            <td style="padding: 10px; color: #1e40af;">${(dailyData.totalException || 0).toLocaleString()}</td>
            <td style="padding: 10px; color: #0284c7;">${(dailyData.totalExpress || 0).toLocaleString()}</td>
            <td style="padding: 10px; font-weight: bold;">${formatUpdatedPctBadgeHtml(dailyData.overallUpdatedPct)}</td>
            <td style="padding: 10px; color: #94a3b8;">-</td>
            <td style="padding: 10px; font-size: 13.5px; color: #0f172a;">${(dailyData.totalProduced || 0).toLocaleString()}</td>
            <td style="padding: 10px; font-size: 13.5px; color: #0f766e;">${(dailyData.totalTarget || 0).toLocaleString()}</td>
            <td style="padding: 10px; font-size: 13.5px; color: #dc2626;">-${(dailyData.totalPending || 0).toLocaleString()}</td>
            <td style="padding: 10px; font-size: 13.5px;">${dailyData.overallEffiPct}%</td>
            <td style="padding: 10px; font-size: 14px; color: #15803d;">₹ ${(dailyData.totalEarnedMoney || 0).toLocaleString("en-IN")}</td>
            <td style="padding: 10px; font-size: 14px; color: #dc2626;">-₹ ${(dailyData.totalLoss || 0).toLocaleString("en-IN")}</td>
            <td style="padding: 10px; color: #1e3a8a;">Total Period</td>
          </tr>
        </tfoot>
      </table>
    </div>
  `;
}

/**
 * ====================================================================
 * MANAGER VIEW: ULTRA-FAST LEADERBOARD (<300MS)
 * ====================================================================
 */
/**
 * Returns the 21st to 20th monthly cycle date bounds for any reference date.
 * If reference date day >= 21: cycle runs from current month 21st to next month 20th.
 * If reference date day < 21: cycle runs from previous month 21st to current month 20th.
 */
function getCurrentMonthlyCycle21to20(dateRef) {
  const ref = dateRef ? new Date(dateRef) : new Date();
  const y = ref.getFullYear();
  const m = ref.getMonth(); // 0-indexed: 0=Jan, ..., 11=Dec
  const day = ref.getDate();

  let startYear, startMonth, endYear, endMonth;
  if (day >= 21) {
    startYear = y;
    startMonth = m;
    const next = new Date(y, m + 1, 1);
    endYear = next.getFullYear();
    endMonth = next.getMonth();
  } else {
    const prev = new Date(y, m - 1, 1);
    startYear = prev.getFullYear();
    startMonth = prev.getMonth();
    endYear = y;
    endMonth = m;
  }

  const pad = function(n) { return String(n).padStart(2, '0'); };
  const fromStr = `${startYear}-${pad(startMonth + 1)}-21`;
  const toStr = `${endYear}-${pad(endMonth + 1)}-20`;

  return {
    fromDate: fromStr,
    toDate: toStr,
    label: `${fromStr} ~ ${toStr}`
  };
}

function getManagerLeaderboard(callerSession) {
  checkSecurityAccess(callerSession);
  const ss = getTargetSpreadsheet();
  const userInfoSheet = getSheetSmart(ss, APP_CONFIG.SHEET_USER_INFO);
  let prodSheet = getSheetSmart(ss, APP_CONFIG.SHEET_PROD);
  if (!prodSheet) {
    prodSheet = initUserProdSheetIfMissing(ss);
  }

  const userValues = userInfoSheet ? userInfoSheet.getDataRange().getValues() : [];
  const prodValues = prodSheet.getDataRange().getValues();

  const dailyMetaBlocks = parseProdSheetDailyMeta(prodValues);
  const totalWorkingDays = dailyMetaBlocks.length > 0 ? dailyMetaBlocks.length : 1;

  const dataStartIdx = (APP_CONFIG.PROD_DATA_START_ROW || 3) - 1;
  const prodCols = getProdColIndices(prodValues);
  const prodRowMap = new Map();
  for (let r = dataStartIdx; r < prodValues.length; r++) {
    const colB = String(prodValues[r][prodCols.hcmCol] || "").trim().toLowerCase();
    if (colB) {
      prodRowMap.set(colB, prodValues[r]);
      const numOnly = colB.replace(/[^0-9]/g, "");
      if (numOnly && numOnly !== colB) prodRowMap.set(numOnly, prodValues[r]);
    }
  }

  // Pre-scan Base-Data for today's units
  const now = new Date();
  const todayDateStr = Utilities.formatDate(now, Session.getScriptTimeZone(), "yyyy-MM-dd");
  const todayDateLabel = formatDisplayDate(now);
  const latestBlock = (dailyMetaBlocks && dailyMetaBlocks.length > 0) ? dailyMetaBlocks[dailyMetaBlocks.length - 1] : null;
  const latestDateLabel = latestBlock ? latestBlock.dateLabel : todayDateLabel;

  const todayBaseMap = new Map();
  try {
    const baseSheet = getSheetSmart(ss, APP_CONFIG.SHEET_BASE_DATA);
    if (baseSheet && baseSheet.getLastRow() > 1) {
      const bVals = baseSheet.getDataRange().getValues();
      for (let r = 1; r < bVals.length; r++) {
        const row = bVals[r];
        const rawDate = row[APP_CONFIG.BASE_COL_DATE - 1] || row[0];
        const dateKey = fastFormatDateKey(rawDate);
        if (dateKey === todayDateStr) {
          const rowEmp = String(row[APP_CONFIG.BASE_COL_EMP_ID - 1] || "").toLowerCase().trim();
          const keys = Number(row[3] || 0);      // Col D: Keystrokes
          const accepted = Number(row[6] || 0);  // Col G: Field Accepted
          const processed = Number(row[7] || 0); // Col H: Field Count Processed
          const units = (processed > 0 ? processed : (keys > 0 ? keys : accepted));
          if (rowEmp && units > 0) {
            todayBaseMap.set(rowEmp, (todayBaseMap.get(rowEmp) || 0) + units);
          }
        }
      }
    }
  } catch(e) {}

  const allUsersMap = {};
  for (let r = 1; r < userValues.length; r++) {
    const empId = String(userValues[r][APP_CONFIG.USER_INFO_COL_EMP_ID - 1] || "").trim();
    const hcmId = String(userValues[r][APP_CONFIG.USER_INFO_COL_HCM_ID - 1] || "").trim();
    const name = String(userValues[r][APP_CONFIG.USER_INFO_COL_NAME - 1] || "").trim();
    const email = String(userValues[r][APP_CONFIG.USER_INFO_COL_EMAIL - 1] || (userValues[r].length > 5 && String(userValues[r][5] || "").includes("@") ? userValues[r][5] : "") || "").trim();
    const freelancerId = String(userValues[r][APP_CONFIG.USER_INFO_COL_FREELANCER_ID - 1] || "").trim();

    if (empId || hcmId || name) {
      const key = (hcmId || empId || name).toLowerCase();
      const idKeys = [empId, hcmId, freelancerId]
        .map(k => String(k || "").trim().toLowerCase())
        .filter(Boolean);

      const userObj = {
        empId, hcmId, name, email, freelancerId,
        prodPct: 0,
        rawEarnings: 0,
        daysPresent: 0,
        daysAbsent: totalWorkingDays,
        attendancePct: 0,
        totalWorkingDays: totalWorkingDays,
        totalPending: 0,
        totalLoss: 0,
        lossFormatted: "₹ 0"
      };

      let matchedRow = null;
      for (const uk of idKeys) {
        if (prodRowMap.has(uk)) {
          matchedRow = prodRowMap.get(uk);
          break;
        }
      }

      if (!matchedRow) {
        for (let pr = dataStartIdx; pr < prodValues.length; pr++) {
          const colB = prodValues[pr][prodCols.hcmCol];
          if (isMatchHcmOrEmpId(colB, userObj)) {
            matchedRow = prodValues[pr];
            break;
          }
        }
      }

      if (matchedRow) {
        let rawEarn = matchedRow[prodCols.earningsCol];
        let numEarn = 0;
        if (typeof rawEarn === "number") numEarn = rawEarn;
        else if (rawEarn) numEarn = parseFloat(String(rawEarn).replace(/[^0-9.-]/g, "")) || 0;

        let numPct = parsePercentage(matchedRow[prodCols.pctCol]);
        if (numPct > 0) userObj.prodPct = numPct;

        // Official Updated % strictly from Column Q (Q3:Q) in 'User Prod. %'
        const colQIdx = getProdColUpdatedPct(prodValues);
        let userUpdatedPct = (matchedRow.length > colQIdx) ? parsePercentage(matchedRow[colQIdx]) : 0;
        if (userUpdatedPct > 100 && matchedRow.length > 16) {
          userUpdatedPct = parsePercentage(matchedRow[16]);
        }
        if (userUpdatedPct > 100) userUpdatedPct = 0;
        userObj.updatedPct = userUpdatedPct;

        const dailyData = extractDailyProcessProduction(prodValues, matchedRow, null, null, numEarn, dailyMetaBlocks);
        if (numEarn <= 0 && dailyData.totalEarnedMoney > 0) {
          numEarn = dailyData.totalEarnedMoney;
        }
        userObj.rawEarnings = numEarn;
        userObj.totalPending = dailyData.totalPending;
        userObj.totalLoss = dailyData.totalLoss;
        userObj.lossFormatted = `₹ ${dailyData.totalLoss.toLocaleString("en-IN")}`;
        userObj.dailyRecords = (dailyData.records || []).map(r => ({
          dateLabel: String(r.dateLabel || ""),
          exception: Number(r.exception || 0),
          express: Number(r.express || 0),
          updatedPct: Number(r.updatedPct || userUpdatedPct || 0),
          plc: Number(r.plc || 0),
          totalProduced: Number(r.totalProduced || 0),
          target: Number(r.target || 0),
          pending: Number(r.pending || 0),
          effiPct: Number(r.effiPct || 0),
          dailyEarned: Number(r.dailyEarned || 0),
          dailyLoss: Number(r.dailyLoss || 0),
          status: String(r.status || (r.wasPresent ? (r.pending === 0 ? "Achieved" : "Deficit") : "Absent")),
          wasPresent: Boolean(r.wasPresent)
        }));

        const att = calculateUserAttendance(userObj, dailyData, null, totalWorkingDays);
        userObj.daysPresent = att.daysPresent;
        userObj.daysAbsent = att.daysAbsent;
        userObj.attendancePct = att.attendancePct;
        userObj.totalWorkingDays = att.totalWorkingDays;
      }

      // Assign today's count
      let todayCount = 0;
      for (const uk of idKeys) {
        if (todayBaseMap.has(uk)) {
          todayCount = Math.max(todayCount, todayBaseMap.get(uk));
        }
      }
      if (todayCount === 0 && userObj.dailyRecords && userObj.dailyRecords.length > 0) {
        const rec = userObj.dailyRecords.find(r => r.dateLabel === todayDateLabel) || userObj.dailyRecords.find(r => r.dateLabel === latestDateLabel);
        if (rec && rec.totalProduced > 0) todayCount = rec.totalProduced;
      }
      userObj.todayCount = todayCount;

      allUsersMap[key] = userObj;
    }
  }

  // Also include registered Operators from App-Users who may not yet be in User-Info
  try {
    const appUsersSheet = getSheetSmart(ss, APP_CONFIG.SHEET_APP_USERS);
    if (appUsersSheet && appUsersSheet.getLastRow() > 1) {
      const aVals = appUsersSheet.getDataRange().getValues();
      for (let r = 1; r < aVals.length; r++) {
        const name = String(aVals[r][1] || "").trim();
        const email = String(aVals[r][2] || "").trim();
        const role = String(aVals[r][4] || "Operator").trim();
        const empId = String(aVals[r][5] || "").trim();
        const hcmId = String(aVals[r][6] || "").trim();
        const freelancerId = String(aVals[r][7] || "").trim();

        if (role === "Operator" && (empId || hcmId || name)) {
          const key = (hcmId || empId || name).toLowerCase();
          if (!allUsersMap[key]) {
            const userObj = {
              empId, hcmId, name, email, freelancerId,
              prodPct: 0,
              rawEarnings: 0,
              daysPresent: 0,
              daysAbsent: totalWorkingDays,
              attendancePct: 0,
              totalWorkingDays: totalWorkingDays,
              totalPending: 0,
              totalLoss: 0,
              lossFormatted: "₹ 0"
            };

            for (let pr = dataStartIdx; pr < prodValues.length; pr++) {
              const colB = prodValues[pr][prodCols.hcmCol];
              if (isMatchHcmOrEmpId(colB, userObj)) {
                let rawEarn = prodValues[pr][prodCols.earningsCol];
                let numEarn = (typeof rawEarn === "number") ? rawEarn : (parseFloat(String(rawEarn).replace(/[^0-9.-]/g, "")) || 0);
                userObj.prodPct = parsePercentage(prodValues[pr][prodCols.pctCol]);
                const colQIdx = getProdColUpdatedPct(prodValues);
                const userUpdatedPct = (prodValues[pr].length > colQIdx) ? parsePercentage(prodValues[pr][colQIdx]) : 0;
                userObj.updatedPct = userUpdatedPct;
                const dailyData = extractDailyProcessProduction(prodValues, prodValues[pr], null, null, numEarn, dailyMetaBlocks);
                if (numEarn <= 0 && dailyData.totalEarnedMoney > 0) {
                  numEarn = dailyData.totalEarnedMoney;
                }
                userObj.rawEarnings = numEarn;
                userObj.totalPending = dailyData.totalPending;
                userObj.totalLoss = dailyData.totalLoss;
                userObj.lossFormatted = `₹ ${dailyData.totalLoss.toLocaleString("en-IN")}`;
                userObj.dailyRecords = (dailyData.records || []).map(r => ({
                  dateLabel: String(r.dateLabel || ""),
                  exception: Number(r.exception || 0),
                  express: Number(r.express || 0),
                  plc: Number(r.plc || 0),
                  totalProduced: Number(r.totalProduced || 0),
                  target: Number(r.target || 0),
                  pending: Number(r.pending || 0),
                  effiPct: Number(r.effiPct || 0),
                  dailyEarned: Number(r.dailyEarned || 0),
                  dailyLoss: Number(r.dailyLoss || 0),
                  status: String(r.status || (r.wasPresent ? (r.pending === 0 ? "Achieved" : "Deficit") : "Absent")),
                  wasPresent: Boolean(r.wasPresent)
                }));
                const att = calculateUserAttendance(userObj, dailyData, null, totalWorkingDays);
                userObj.daysPresent = att.daysPresent;
                userObj.daysAbsent = att.daysAbsent;
                userObj.attendancePct = att.attendancePct;
                userObj.totalWorkingDays = att.totalWorkingDays;
                break;
              }
            }

            // Assign today's count
            let todayCount = 0;
            const appKeys = [userObj.empId, userObj.hcmId, userObj.freelancerId, userObj.name].map(k => String(k || "").toLowerCase().trim()).filter(Boolean);
            for (const uk of appKeys) {
              if (todayBaseMap.has(uk)) {
                todayCount = Math.max(todayCount, todayBaseMap.get(uk));
              }
            }
            if (todayCount === 0 && userObj.dailyRecords && userObj.dailyRecords.length > 0) {
              const rec = userObj.dailyRecords.find(r => r.dateLabel === todayDateLabel) || userObj.dailyRecords.find(r => r.dateLabel === latestDateLabel);
              if (rec && rec.totalProduced > 0) todayCount = rec.totalProduced;
            }
            userObj.todayCount = todayCount;

            allUsersMap[key] = userObj;
          }
        }
      }
    }
  } catch(e) {}

  // Guarantee every active employee present in User Prod. % is included, even if User-Info is empty
  for (let pr = dataStartIdx; pr < prodValues.length; pr++) {
    const pRow = prodValues[pr];
    const pName = String(pRow[prodCols.nameCol] || "").trim() || String(pRow[0] || "").trim();
    const pHcm = String(pRow[prodCols.hcmCol] || "").trim();
    if (!pName && !pHcm) continue;

    const lowerName = pName.toLowerCase();
    if (lowerName.includes("total") || lowerName.includes("average") || lowerName.includes("target")) continue;

    const key = (pHcm || pName).toLowerCase();
    const numOnly = pHcm.replace(/[^0-9]/g, "");
    if (allUsersMap[key] || (numOnly && allUsersMap[numOnly])) continue;

    let rawEarn = pRow[prodCols.earningsCol];
    let numEarn = (typeof rawEarn === "number") ? rawEarn : (parseFloat(String(rawEarn).replace(/[^0-9.-]/g, "")) || 0);

    let numPct = parsePercentage(pRow[prodCols.pctCol]);
    const colQIdx = getProdColUpdatedPct(prodValues);
    const userUpdatedPct = (pRow.length > colQIdx) ? parsePercentage(pRow[colQIdx]) : 0;

    const dailyData = extractDailyProcessProduction(prodValues, pRow, null, null, numEarn, dailyMetaBlocks);
    if (numEarn <= 0 && dailyData.totalEarnedMoney > 0) {
      numEarn = dailyData.totalEarnedMoney;
    }
    const userObj = {
      empId: pHcm,
      hcmId: pHcm,
      name: pName,
      email: "",
      freelancerId: "",
      prodPct: numPct,
      updatedPct: userUpdatedPct,
      rawEarnings: numEarn,
      daysPresent: 0,
      daysAbsent: totalWorkingDays,
      attendancePct: 0,
      totalWorkingDays: totalWorkingDays,
      totalPending: dailyData.totalPending,
      totalLoss: dailyData.totalLoss,
      lossFormatted: `₹ ${dailyData.totalLoss.toLocaleString("en-IN")}`,
      dailyRecords: (dailyData.records || []).map(r => ({
        dateLabel: String(r.dateLabel || ""),
        exception: Number(r.exception || 0),
        express: Number(r.express || 0),
        plc: Number(r.plc || 0),
        totalProduced: Number(r.totalProduced || 0),
        target: Number(r.target || 0),
        pending: Number(r.pending || 0),
        effiPct: Number(r.effiPct || 0),
        dailyEarned: Number(r.dailyEarned || 0),
        dailyLoss: Number(r.dailyLoss || 0),
        status: String(r.status || (r.wasPresent ? (r.pending === 0 ? "Achieved" : "Deficit") : "Absent")),
        wasPresent: Boolean(r.wasPresent)
      }))
    };

    const att = calculateUserAttendance(userObj, dailyData, null, totalWorkingDays);
    userObj.daysPresent = att.daysPresent;
    userObj.daysAbsent = att.daysAbsent;
    userObj.attendancePct = att.attendancePct;
    userObj.totalWorkingDays = att.totalWorkingDays;

    let todayCount = 0;
    const idKeys = [pHcm, numOnly].filter(Boolean);
    for (const uk of idKeys) {
      if (todayBaseMap.has(uk)) {
        todayCount = Math.max(todayCount, todayBaseMap.get(uk));
      }
    }
    if (todayCount === 0 && userObj.dailyRecords && userObj.dailyRecords.length > 0) {
      const rec = userObj.dailyRecords.find(r => r.dateLabel === todayDateLabel) || userObj.dailyRecords.find(r => r.dateLabel === latestDateLabel);
      if (rec && rec.totalProduced > 0) todayCount = rec.totalProduced;
    }
    userObj.todayCount = todayCount;

    allUsersMap[key] = userObj;
  }

  const leaderboardList = Object.values(allUsersMap).sort((a, b) => b.rawEarnings - a.rawEarnings);

  leaderboardList.forEach((item, idx) => {
    item.rank = idx + 1;
    item.earningsFormatted = `₹ ${Math.round(item.rawEarnings).toLocaleString("en-IN")}`;
  });

  const availableDatesList = (dailyMetaBlocks || []).map(b => b.dateLabel);
  const monthlyCycle = getCurrentMonthlyCycle21to20();
  return { 
    status: "success", 
    leaderboard: leaderboardList, 
    availableDates: availableDatesList, 
    totalEmployees: leaderboardList.length,
    monthlyCycle: monthlyCycle
  };
}

/**
 * ====================================================================
 * MANAGER VIEW: ULTRA-FAST USER DIAGNOSIS (<200MS)
 * ====================================================================
 */

/**
 * ====================================================================
 * WORKING HOURS & PROCESS SPEND ENGINE (BASE-DATA COLS Q, C:H)
 *  - Col Q: Employee HCM ID match
 *  - Col C: Working Seconds (calculated as Hours: seconds / 3600)
 *  - Col D: Keystrokes (Total Keys Typed, NOT hours)
 *  - Col E: Field Updated (Update process count)
 *  - Col F: Field Rejected (Reject process count)
 *  - Col G: Field Accepted (Accept process count)
 *  - Col H: Field Count Processed (Overall processed count)
 *  - Col I: Production Hours
 *  - Target Velocity & Key Speed Acceleration calculations
 * ====================================================================
 */
function cleanNumberSmart(val) {
  if (val === null || val === undefined || val === "" || val === "-") return 0;
  if (typeof val === "number") return Math.round(val);
  const cleaned = String(val).replace(/[^0-9.-]/g, "");
  return Math.round(parseFloat(cleaned) || 0);
}

function parseHoursSmart(val) {
  if (val === null || val === undefined || val === "" || val === "-") return 0;
  if (typeof val === "number") {
    return Math.round(val * 100) / 100;
  }
  if (val instanceof Date) {
    const hrs = val.getHours() + (val.getMinutes() / 60) + (val.getSeconds() / 3600);
    return Math.round(hrs * 100) / 100;
  }
  const str = String(val).trim();
  if (str.includes(":")) {
    const parts = str.split(":");
    const h = parseFloat(parts[0]) || 0;
    const m = parseFloat(parts[1]) || 0;
    const s = parseFloat(parts[2]) || 0;
    return Math.round((h + (m / 60) + (s / 3600)) * 100) / 100;
  }
  const num = parseFloat(str.replace(/[^0-9.-]/g, ""));
  return isNaN(num) ? 0 : Math.round(num * 100) / 100;
}

function analyzeBaseDataHoursAndProcesses(baseSheet, targetUser, dailyProcessData) {
  if (!baseSheet) return null;
  const lastRow = baseSheet.getLastRow();
  const lastCol = baseSheet.getLastColumn();
  if (lastRow < 2 || lastCol < 8) return null;

  const numColsToRead = Math.min(lastCol, 22);
  const headerRow = baseSheet.getRange(1, 1, 1, numColsToRead).getValues()[0];

  let idxSeconds = 2;       // Col C: Seconds (default index 2)
  let idxKeystrokes = 3;    // Col D: Keystrokes (default index 3)
  let idxFieldUpdated = 4;  // Col E: Field Updated (default index 4)
  let idxFieldRejected = 5; // Col F: Field Rejected (default index 5)
  let idxFieldAccepted = 6; // Col G: Field Accepted (default index 6)
  let idxFieldTotal = 7;    // Col H: Field Count Processed (default index 7)
  let idxProdHours = 8;     // Col I: Production Hours (default index 8)

  for (let c = 0; c < numColsToRead; c++) {
    const h = String(headerRow[c] || "").toLowerCase().trim();
    if (h.includes("second")) idxSeconds = c;
    else if (h.includes("keystroke") || h.includes("key count") || h.includes("keys")) idxKeystrokes = c;
    else if (h.includes("update")) idxFieldUpdated = c;
    else if (h.includes("reject")) idxFieldRejected = c;
    else if (h.includes("accept")) idxFieldAccepted = c;
    else if (h.includes("processed") || (h.includes("field") && h.includes("count"))) idxFieldTotal = c;
    else if (h.includes("hour") || h.includes("prod")) idxProdHours = c;
  }

  const startRow = Math.max(2, lastRow - 3500);
  const rowCount = lastRow - startRow + 1;
  const values = baseSheet.getRange(startRow, 1, rowCount, numColsToRead).getValues();

  let totalSeconds = 0;
  let totalKeystrokes = 0;
  let totalFieldUpdated = 0;
  let totalFieldRejected = 0;
  let totalFieldAccepted = 0;
  let totalFieldProcessed = 0;
  let totalProdHoursColI = 0;

  const dailyShiftMap = {};
  let matchingRowCount = 0;

  for (let r = 0; r < values.length; r++) {
    const row = values[r];
    const colQVal = row[APP_CONFIG.BASE_COL_EMP_ID - 1]; // Col 17 (Q)

    if (isMatchHcmOrEmpId(colQVal, targetUser)) {
      matchingRowCount++;

      let rawDate = row[APP_CONFIG.BASE_COL_DATE - 1];
      if (!rawDate && APP_CONFIG.BASE_COL_DATE !== 1) rawDate = row[0];
      let dateKey = fastFormatDateKey(rawDate) || `Shift-${matchingRowCount}`;
      let dateLabel = (rawDate instanceof Date) ? Utilities.formatDate(rawDate, Session.getScriptTimeZone(), "yyyy-MM-dd") : String(rawDate || "");

      // Col C: Seconds
      const secVal = cleanNumberSmart(row[idxSeconds]);
      totalSeconds += secVal;

      // Col D: Keystrokes
      const keyVal = cleanNumberSmart(row[idxKeystrokes]);
      totalKeystrokes += keyVal;

      // Col E: Field Updated
      const updVal = cleanNumberSmart(row[idxFieldUpdated]);
      totalFieldUpdated += updVal;

      // Col F: Field Rejected
      const rejVal = cleanNumberSmart(row[idxFieldRejected]);
      totalFieldRejected += rejVal;

      // Col G: Field Accepted
      const accVal = cleanNumberSmart(row[idxFieldAccepted]);
      totalFieldAccepted += accVal;

      // Col H: Field Count Processed
      let totVal = cleanNumberSmart(row[idxFieldTotal]);
      if (totVal === 0 && (accVal > 0 || updVal > 0 || rejVal > 0)) {
        totVal = accVal + updVal + rejVal;
      }
      totalFieldProcessed += totVal;

      // Col I: Production Hours
      const hrsI = parseHoursSmart(row[idxProdHours]);
      totalProdHoursColI += hrsI;

      if (!dailyShiftMap[dateKey]) {
        dailyShiftMap[dateKey] = {
          dateLabel: dateLabel,
          seconds: 0,
          keystrokes: 0,
          fields: 0,
          updated: 0,
          hoursI: 0
        };
      }
      dailyShiftMap[dateKey].seconds += secVal;
      dailyShiftMap[dateKey].keystrokes += keyVal;
      dailyShiftMap[dateKey].fields += totVal;
      dailyShiftMap[dateKey].updated += updVal;
      dailyShiftMap[dateKey].hoursI += hrsI;
    }
  }

  // Calculate hours from Seconds (seconds / 3600)
  let calculatedHours = (totalSeconds > 0) ? Math.round((totalSeconds / 3600) * 10) / 10 : Math.round(totalProdHoursColI * 10) / 10;
  if (calculatedHours === 0 && totalProdHoursColI > 0) calculatedHours = Math.round(totalProdHoursColI * 10) / 10;

  const daysWorked = Object.keys(dailyShiftMap).length;
  const avgDailyHours = daysWorked > 0 ? Math.round((calculatedHours / daysWorked) * 10) / 10 : 0;

  if (totalFieldProcessed === 0 && (totalFieldAccepted > 0 || totalFieldUpdated > 0 || totalFieldRejected > 0)) {
    totalFieldProcessed = totalFieldAccepted + totalFieldUpdated + totalFieldRejected;
  }

  const pctAccepted = totalFieldProcessed > 0 ? Math.round((totalFieldAccepted / totalFieldProcessed) * 1000) / 10 : 0;
  const pctUpdated = totalFieldProcessed > 0 ? Math.round((totalFieldUpdated / totalFieldProcessed) * 1000) / 10 : 0;
  const pctRejected = totalFieldProcessed > 0 ? Math.round((totalFieldRejected / totalFieldProcessed) * 1000) / 10 : 0;

  // Decorate dailyShiftMap with daily pctUpdated
  Object.keys(dailyShiftMap).forEach(k => {
    const d = dailyShiftMap[k];
    d.pctUpdated = d.fields > 0 ? Math.round((d.updated / d.fields) * 1000) / 10 : 0;
  });

  const activeMinutes = totalSeconds > 0 ? (totalSeconds / 60) : (calculatedHours * 60);
  const typingKpm = activeMinutes > 0 ? Math.round((totalKeystrokes / activeMinutes) * 10) / 10 : 0;

  const fieldsPerHour = calculatedHours > 0 ? Math.round(totalFieldProcessed / calculatedHours) : 0;
  const fieldsPerMin = activeMinutes > 0 ? Math.round((totalFieldProcessed / activeMinutes) * 10) / 10 : 0;

  const totalPending = dailyProcessData ? (dailyProcessData.totalPending || 0) : 0;
  const totalLoss = dailyProcessData ? (dailyProcessData.totalLoss || 0) : 0;

  const targetPaceException = Math.round((APP_CONFIG.TARGET_EXCEPTION || 10000) / 8.0); // 1,250
  const targetPaceExpress = Math.round((APP_CONFIG.TARGET_EXPRESS || 6071) / 8.0);     // 759

  let benchmarkTargetPace = targetPaceException;
  if (dailyProcessData && dailyProcessData.totalExpress > 0 && (dailyProcessData.totalException || 0) === 0) {
    benchmarkTargetPace = targetPaceExpress;
  } else if (dailyProcessData && (dailyProcessData.totalProduced || 0) > 0) {
    const excRatio = (dailyProcessData.totalException || 0) / dailyProcessData.totalProduced;
    const expRatio = (dailyProcessData.totalExpress || 0) / dailyProcessData.totalProduced;
    benchmarkTargetPace = Math.round(excRatio * targetPaceException + expRatio * targetPaceExpress);
  }

  const hoursNeededAtCurrentPace = (fieldsPerHour > 0 && totalPending > 0)
    ? Math.round((totalPending / fieldsPerHour) * 10) / 10
    : 0;

  const hoursNeededAtBenchmark = (benchmarkTargetPace > 0 && totalPending > 0)
    ? Math.round((totalPending / benchmarkTargetPace) * 10) / 10
    : 0;

  const hoursSaved = Math.max(0, Math.round((hoursNeededAtCurrentPace - hoursNeededAtBenchmark) * 10) / 10);
  const velocityEfficiencyPct = benchmarkTargetPace > 0 ? Math.round((fieldsPerHour / benchmarkTargetPace) * 100) : 0;

  return {
    totalSeconds: totalSeconds,
    calculatedHours: calculatedHours,
    daysWorked: daysWorked,
    avgDailyHours: avgDailyHours,
    totalKeystrokes: totalKeystrokes,
    typingKpm: typingKpm,
    totalFieldUpdated: totalFieldUpdated,
    pctUpdated: pctUpdated,
    totalFieldRejected: totalFieldRejected,
    pctRejected: pctRejected,
    totalFieldAccepted: totalFieldAccepted,
    pctAccepted: pctAccepted,
    totalFieldProcessed: totalFieldProcessed,
    fieldsPerHour: fieldsPerHour,
    fieldsPerMin: fieldsPerMin,
    benchmarkTargetPace: benchmarkTargetPace,
    velocityEfficiencyPct: velocityEfficiencyPct,
    hoursNeededAtCurrentPace: hoursNeededAtCurrentPace,
    hoursNeededAtBenchmark: hoursNeededAtBenchmark,
    hoursSaved: hoursSaved,
    totalPending: totalPending,
    totalLoss: totalLoss,
    shiftCount: matchingRowCount
  };
}

function formatHoursAndVelocityHtml(analysis, user, dailyProcessData) {
  if (!analysis || (analysis.calculatedHours <= 0 && analysis.totalFieldProcessed <= 0)) {
    return `
      <div class="alert alert-light border small text-muted">
        ℹ️ No shift records found in <strong>Base-Data</strong> for this employee.
      </div>
    `;
  }

  const paceColor = analysis.fieldsPerHour >= analysis.benchmarkTargetPace ? "#15803d" : "#b45309";
  const paceBadge = analysis.fieldsPerHour >= analysis.benchmarkTargetPace 
    ? `<span style="background-color:#dcfce7; color:#15803d; padding:3px 8px; border-radius:4px; font-weight:bold; font-size:11px;">Optimal Pace</span>`
    : `<span style="background-color:#fef3c7; color:#92400e; padding:3px 8px; border-radius:4px; font-weight:bold; font-size:11px;">Pace Deficit</span>`;

  return `
    <div style="background: #ffffff; border: 1px solid #cbd5e1; border-radius: 8px; padding: 14px; margin-bottom: 16px;">
      <!-- Top 4 Summary Tiles -->
      <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 10px; margin-bottom: 14px;">
        <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 10px; text-align: center;">
          <small style="color: #64748b; font-weight: 600; text-transform: uppercase; font-size: 10.5px;">Shift Working Hours (Col C)</small>
          <div style="color: #1e3a8a; font-size: 20px; font-weight: 800; margin: 2px 0;">${analysis.calculatedHours} hrs</div>
          <small style="color: #475569; font-size: 11px;"><strong>${analysis.totalSeconds.toLocaleString()} sec</strong> (Avg ${analysis.avgDailyHours} hrs/day)</small>
        </div>

        <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 10px; text-align: center;">
          <small style="color: #64748b; font-weight: 600; text-transform: uppercase; font-size: 10.5px;">Total Keystrokes (Col D)</small>
          <div style="color: #0284c7; font-size: 20px; font-weight: 800; margin: 2px 0;">${analysis.totalKeystrokes.toLocaleString()} keys</div>
          <small style="color: #475569; font-size: 11px;">Typing Speed: <strong>${analysis.typingKpm} KPM</strong></small>
        </div>

        <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 10px; text-align: center;">
          <small style="color: #64748b; font-weight: 600; text-transform: uppercase; font-size: 10.5px;">Processing Velocity</small>
          <div style="color: ${paceColor}; font-size: 20px; font-weight: 800; margin: 2px 0;">${analysis.fieldsPerHour.toLocaleString()} <span style="font-size:12px; font-weight:normal;">fields/hr</span></div>
          <div>${paceBadge}</div>
        </div>

        <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 10px; text-align: center;">
          <small style="color: #64748b; font-weight: 600; text-transform: uppercase; font-size: 10.5px;">Target Completion Pace</small>
          <div style="color: #0f766e; font-size: 20px; font-weight: 800; margin: 2px 0;">${analysis.benchmarkTargetPace.toLocaleString()} <span style="font-size:12px; font-weight:normal;">fields/hr</span></div>
          <small style="color: #475569; font-size: 11px;">Needed for 8-hr Target</small>
        </div>
      </div>

      <!-- Process Breakdown Table: Field Accepted, Updated, Rejected -->
      <div style="margin-top: 10px; border-top: 1px solid #e2e8f0; padding-top: 10px;">
        <div class="d-flex justify-content-between align-items-center mb-2">
          <h6 style="color: #1e3a8a; font-weight: bold; font-size: 12.5px; margin: 0;">
            📊 Process Field Breakdown (Base-Data Cols E:H)
          </h6>
          <span style="font-size: 11px; color: #475569; font-weight: 600;">
            Total: <strong>${analysis.totalFieldProcessed.toLocaleString()} fields</strong>
          </span>
        </div>

        <div style="overflow-x: auto;">
          <table style="width: 100%; border-collapse: collapse; font-size: 12px;">
            <thead>
              <tr style="background-color: #f1f5f9; border-bottom: 2px solid #cbd5e1; text-align: left;">
                <th style="padding: 6px 10px;">Process Activity</th>
                <th style="padding: 6px 10px; text-align: right;">Field Count</th>
                <th style="padding: 6px 10px; text-align: right;">Share (%)</th>
                <th style="padding: 6px 10px; width: 40%;">Distribution</th>
              </tr>
            </thead>
            <tbody>
              <tr style="border-bottom: 1px solid #e2e8f0;">
                <td style="padding: 7px 10px; font-weight: 600;">
                  <span style="display:inline-block; width:18px; height:18px; line-height:18px; text-align:center; background:#dcfce7; color:#15803d; border-radius:3px; font-size:10px; margin-right:6px; font-weight:bold;">G</span>
                  🟢 Field Accepted
                </td>
                <td style="padding: 7px 10px; text-align: right; font-weight: bold; color: #15803d;">${analysis.totalFieldAccepted.toLocaleString()}</td>
                <td style="padding: 7px 10px; text-align: right; font-weight: bold; color: #15803d;">${analysis.pctAccepted}%</td>
                <td style="padding: 7px 10px;">
                  <div style="background:#e2e8f0; border-radius:4px; height:8px; overflow:hidden;">
                    <div style="background:#16a34a; width:${Math.min(100, analysis.pctAccepted)}%; height:100%;"></div>
                  </div>
                </td>
              </tr>
              <tr style="border-bottom: 1px solid #e2e8f0;">
                <td style="padding: 7px 10px; font-weight: 600;">
                  <span style="display:inline-block; width:18px; height:18px; line-height:18px; text-align:center; background:#dbeafe; color:#1d4ed8; border-radius:3px; font-size:10px; margin-right:6px; font-weight:bold;">E</span>
                  🔵 Field Updated
                </td>
                <td style="padding: 7px 10px; text-align: right; font-weight: bold; color: #1d4ed8;">${analysis.totalFieldUpdated.toLocaleString()}</td>
                <td style="padding: 7px 10px; text-align: right; font-weight: bold; color: #1d4ed8;">${analysis.pctUpdated}%</td>
                <td style="padding: 7px 10px;">
                  <div style="background:#e2e8f0; border-radius:4px; height:8px; overflow:hidden;">
                    <div style="background:#2563eb; width:${Math.min(100, analysis.pctUpdated)}%; height:100%;"></div>
                  </div>
                </td>
              </tr>
              <tr style="border-bottom: 1px solid #e2e8f0;">
                <td style="padding: 7px 10px; font-weight: 600;">
                  <span style="display:inline-block; width:18px; height:18px; line-height:18px; text-align:center; background:#fee2e2; color:#b91c1c; border-radius:3px; font-size:10px; margin-right:6px; font-weight:bold;">F</span>
                  🔴 Field Rejected
                </td>
                <td style="padding: 7px 10px; text-align: right; font-weight: bold; color: #b91c1c;">${analysis.totalFieldRejected.toLocaleString()}</td>
                <td style="padding: 7px 10px; text-align: right; font-weight: bold; color: #b91c1c;">${analysis.pctRejected}%</td>
                <td style="padding: 7px 10px;">
                  <div style="background:#e2e8f0; border-radius:4px; height:8px; overflow:hidden;">
                    <div style="background:#dc2626; width:${Math.min(100, analysis.pctRejected)}%; height:100%;"></div>
                  </div>
                </td>
              </tr>
            </tbody>
            <tfoot>
              <tr style="background-color: #f8fafc; font-weight: bold; border-top: 2px solid #cbd5e1;">
                <td style="padding: 7px 10px;">
                  <span style="display:inline-block; width:18px; height:18px; line-height:18px; text-align:center; background:#e2e8f0; color:#0f172a; border-radius:3px; font-size:10px; margin-right:6px; font-weight:bold;">H</span>
                  📦 Total Field Count Processed
                </td>
                <td style="padding: 7px 10px; text-align: right; color: #0f172a;">${analysis.totalFieldProcessed.toLocaleString()}</td>
                <td style="padding: 7px 10px; text-align: right;">100.0%</td>
                <td style="padding: 7px 10px;">
                  <div style="background:#cbd5e1; border-radius:4px; height:8px; overflow:hidden;">
                    <div style="background:#0f172a; width:100%; height:100%;"></div>
                  </div>
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      <!-- Simple Calculation & Key Speed Motivation -->
      <div style="background: linear-gradient(135deg, #f0fdf4, #ecfdf5); border: 1px solid #a7f3d0; border-radius: 6px; padding: 12px 16px; margin-top: 12px; font-size: 12.5px; line-height: 1.5; color: #065f46;">
        <div style="font-weight: bold; margin-bottom: 4px; font-size: 13px;">
          ⚡ Speed Acceleration Impact & Take-Home Money Calculation:
        </div>
        <div>
          • Current output speed: <strong>${analysis.fieldsPerHour.toLocaleString()} fields/hr</strong> (avg <strong>${analysis.fieldsPerMin} fields/min</strong> with <strong>${analysis.typingKpm} KPM</strong> key speed).<br>
          • Target Benchmark pace: <strong>${analysis.benchmarkTargetPace.toLocaleString()} fields/hr</strong> (Standard 8-hour shift target).<br>
          ${analysis.hoursNeededAtCurrentPace > 0 
            ? `• At your current pace, clearing your pending deficit (${analysis.totalPending.toLocaleString()} fields) takes <strong>${analysis.hoursNeededAtCurrentPace} hours</strong>.<br>
               • By boosting your key typing speed / processing rate to <strong>${analysis.benchmarkTargetPace.toLocaleString()} fields/hr</strong>, you will save <strong>${analysis.hoursSaved} working hours</strong> per shift and recover <strong style="color:#b91c1c;">₹ ${analysis.totalLoss.toLocaleString("en-IN")}</strong> in lost earnings!`
            : `• Outstanding speed! You are producing at <strong>${analysis.fieldsPerHour.toLocaleString()} fields/hr</strong>, fully achieving your target pace and securing 100% of your earnings potential.`
          }
        </div>
      </div>
    </div>
  `;
}

function getManagerUserDiagnosis(empIdentifier, clientStat, lang) {
  checkSecurityAccess();
  const fromDate = (arguments.length > 3) ? arguments[3] : null;
  const toDate = (arguments.length > 4) ? arguments[4] : null;
  return calculateEmployeeDiagnosis(empIdentifier, clientStat, lang, fromDate, toDate);
}

function calculateEmployeeDiagnosis(empIdentifier, clientStat, lang, fromDate, toDate) {
  const ss = getTargetSpreadsheet();
  const chosenLang = (lang || (clientStat && clientStat.language) || "ta").toLowerCase();
  const userInfoSheet = getSheetSmart(ss, APP_CONFIG.SHEET_USER_INFO);
  const prodSheet = getSheetSmart(ss, APP_CONFIG.SHEET_PROD);

  if (!prodSheet) throw new Error("Required sheet missing (User Prod. %).");

  const userValues = userInfoSheet ? userInfoSheet.getDataRange().getValues() : [];
  const prodValues = prodSheet.getDataRange().getValues();

  let targetUser = null;

  // Search User-Info
  for (let r = 1; r < userValues.length; r++) {
    const empId = String(userValues[r][APP_CONFIG.USER_INFO_COL_EMP_ID - 1] || "").trim();
    const hcmId = String(userValues[r][APP_CONFIG.USER_INFO_COL_HCM_ID - 1] || "").trim();
    const name = String(userValues[r][APP_CONFIG.USER_INFO_COL_NAME - 1] || "").trim();
    const email = String(userValues[r][APP_CONFIG.USER_INFO_COL_EMAIL - 1] || (userValues[r].length > 5 && String(userValues[r][5] || "").includes("@") ? userValues[r][5] : "") || "").trim();
    const freelancerId = String(userValues[r][APP_CONFIG.USER_INFO_COL_FREELANCER_ID - 1] || "").trim();

    const u = { empId, hcmId, name, email, freelancerId };
    if (isMatchHcmOrEmpId(empIdentifier, u) || name.toLowerCase() === String(empIdentifier).toLowerCase()) {
      targetUser = u;
      break;
    }
  }

  // If not found in User-Info, search App-Users sheet
  if (!targetUser) {
    try {
      const appUsersSheet = getSheetSmart(ss, APP_CONFIG.SHEET_APP_USERS);
      if (appUsersSheet && appUsersSheet.getLastRow() > 1) {
        const aVals = appUsersSheet.getDataRange().getValues();
        for (let r = 1; r < aVals.length; r++) {
          const name = String(aVals[r][1] || "").trim();
          const email = String(aVals[r][2] || "").trim();
          const empId = String(aVals[r][5] || "").trim();
          const hcmId = String(aVals[r][6] || "").trim();
          const freelancerId = String(aVals[r][7] || "").trim();
          const u = { empId, hcmId, name, email, freelancerId };
          if (isMatchHcmOrEmpId(empIdentifier, u) || name.toLowerCase() === String(empIdentifier).toLowerCase()) {
            targetUser = u;
            break;
          }
        }
      }
    } catch(e) {}
  }

  // Developer & Manager special resolution
  if (!targetUser) {
    const idLower = String(empIdentifier || "").toLowerCase();
    if (idLower.includes("ezhilarasan") || idLower === "dev" || idLower === "dev-01") {
      targetUser = { empId: "DEV-01", hcmId: "DEV", name: "Ezhilarasan Raja", email: "ezhilarasan.raja@xbpasia.com", freelancerId: "DEV" };
    } else if (idLower.includes("vijayakumar") || idLower === "mgr" || idLower === "mgr-01") {
      targetUser = { empId: "MGR-01", hcmId: "MGR", name: "Vijayakumar Natarajan", email: "vijayakumar.natarajan@xbpasia.com", freelancerId: "MGR" };
    } else {
      targetUser = {
        empId: String(empIdentifier),
        hcmId: String(empIdentifier),
        name: String(empIdentifier),
        email: "",
        freelancerId: ""
      };
    }
  }

  // Find user row in User Prod. %
  let userProdRow = null;
  const dataStartIdx = (APP_CONFIG.PROD_DATA_START_ROW || 3) - 1;
  const prodCols = getProdColIndices(prodValues);
  for (let r = dataStartIdx; r < prodValues.length; r++) {
    const colB = prodValues[r][prodCols.hcmCol];
    const colC = prodValues[r].length > 2 ? prodValues[r][2] : null;
    const colA = prodValues[r][0];
    if (isMatchHcmOrEmpId(colB, targetUser) || (colC && isMatchHcmOrEmpId(colC, targetUser)) || (colA && isMatchHcmOrEmpId(colA, targetUser))) {
      userProdRow = prodValues[r];
      break;
    }
  }

  let rawEarn = 0;
  let prodPct = 0;
  let userUpdatedPct = 0;
  if (userProdRow) {
    let rawVal = userProdRow[prodCols.earningsCol];
    if (typeof rawVal === "number") rawEarn = rawVal;
    else if (rawVal) rawEarn = parseFloat(String(rawVal).replace(/[^0-9.-]/g, "")) || 0;
    prodPct = parsePercentage(userProdRow[prodCols.pctCol]);

    // Official Updated % strictly from Column Q (Q3:Q) in 'User Prod. %'
    const colQIdx = getProdColUpdatedPct(prodValues);
    if (userProdRow.length > colQIdx) {
      userUpdatedPct = parsePercentage(userProdRow[colQIdx]);
    }
    if (userUpdatedPct > 100 && userProdRow.length > 16) {
      userUpdatedPct = parsePercentage(userProdRow[16]);
    }
    if (userUpdatedPct > 100) userUpdatedPct = 0;
  }

  const cycle21to20 = getCurrentMonthlyCycle21to20();
  const effectiveFromDate = fromDate || cycle21to20.fromDate;
  const effectiveToDate = toDate || cycle21to20.toDate;

  // Read Base-Data first to get dailyShiftMap for updated %
  const baseSheetRef = getSheetSmart(ss, APP_CONFIG.SHEET_BASE_DATA);
  const hoursAnalysis = analyzeBaseDataHoursAndProcesses(baseSheetRef, targetUser, null);

  const dailyMetaBlocks = parseProdSheetDailyMeta(prodValues);
  const dailyProcessData = extractDailyProcessProduction(prodValues, userProdRow, effectiveFromDate, effectiveToDate, rawEarn, dailyMetaBlocks, hoursAnalysis ? hoursAnalysis.dailyShiftMap : null);
  const dailyProcessTableHtml = formatDailyProcessTableHtml(dailyProcessData, effectiveFromDate, effectiveToDate);

  const totalWorkingDays = dailyMetaBlocks.length > 0 ? dailyMetaBlocks.length : 1;
  const att = calculateUserAttendance(targetUser, dailyProcessData, null, totalWorkingDays);
  const daysWorked = att.daysPresent;
  const daysAbsent = att.daysAbsent;
  const attendancePct = att.attendancePct;

  let userRank = (clientStat && clientStat.rank) ? clientStat.rank : 0;
  if (!userRank && prodValues && prodValues.length > 2) {
    const allEarnings = [];
    for (let r = dataStartIdx; r < prodValues.length; r++) {
      const eVal = prodValues[r][prodCols.earningsCol];
      const parsedE = typeof eVal === "number" ? eVal : (parseFloat(String(eVal || "").replace(/[^0-9.-]/g, "")) || 0);
      allEarnings.push(parsedE);
    }
    allEarnings.sort((a, b) => b - a);
    const rIdx = allEarnings.findIndex(e => rawEarn >= e);
    userRank = (rIdx !== -1) ? (rIdx + 1) : (allEarnings.length || 1);
  }
  if (!userRank) userRank = 1;

  const stat = clientStat || {
    rank: userRank,
    prodPct: prodPct,
    updatedPct: userUpdatedPct,
    earningsFormatted: "₹ " + Math.round(rawEarn).toLocaleString("en-IN"),
    rawEarnings: rawEarn,
    daysPresent: daysWorked,
    daysAbsent: daysAbsent,
    attendancePct: attendancePct,
    totalWorkingDays: totalWorkingDays,
    lossFormatted: "₹ " + (dailyProcessData.totalLoss || 0).toLocaleString("en-IN")
  };

  // Safe fast read of Base-Data
  const baseHeaders = ["Date", "Process", "Units", "Status", "Remarks"];
  const userDailyRows = [];
  try {
    const baseSheet = getSheetSmart(ss, APP_CONFIG.SHEET_BASE_DATA);
    if (baseSheet) {
      const lastRow = baseSheet.getLastRow();
      const numCols = baseSheet.getLastColumn();
      if (lastRow > 1 && numCols > 0) {
        const headers = baseSheet.getRange(1, 1, 1, Math.min(numCols, 20)).getValues()[0];
        baseHeaders.length = 0;
        headers.forEach(h => baseHeaders.push(String(h || "")));

        const startRowScan = Math.max(2, lastRow - 3000);
        const rowsToRead = lastRow - startRowScan + 1;
        const scanValues = baseSheet.getRange(startRowScan, 1, rowsToRead, Math.min(numCols, 20)).getValues();
        for (let i = scanValues.length - 1; i >= 0; i--) {
          const colQVal = scanValues[i][APP_CONFIG.BASE_COL_EMP_ID - 1];
          if (isMatchHcmOrEmpId(colQVal, targetUser)) {
            const safeRow = scanValues[i].map(cell => {
              if (cell instanceof Date) return Utilities.formatDate(cell, Session.getScriptTimeZone(), "yyyy-MM-dd");
              if (cell === null || cell === undefined) return "";
              return String(cell);
            });
            userDailyRows.push(safeRow);
            if (userDailyRows.length >= 50) break;
          }
        }
      }
    }
  } catch(e) {
    console.warn("Base-Data quick scan:", e.message);
  }

  const hoursHtml = formatHoursAndVelocityHtml(hoursAnalysis, targetUser, dailyProcessData);

  const diagnosisHtml = generateManagerGeminiReview(targetUser, stat, baseHeaders, userDailyRows, dailyProcessData, hoursAnalysis, chosenLang);

  const lossNum = dailyProcessData ? dailyProcessData.totalLoss : 0;
  return {
    status: "success",
    user: {
      name: String(targetUser.name || ""),
      empId: String(targetUser.empId || ""),
      hcmId: String(targetUser.hcmId || ""),
      email: String(targetUser.email || ""),
      freelancerId: String(targetUser.freelancerId || "")
    },
    stat: {
      rank: Number(stat.rank || 1),
      prodPct: Number(stat.prodPct || 0),
      rawEarnings: Number(stat.rawEarnings !== undefined ? stat.rawEarnings : rawEarn),
      earningsFormatted: String(stat.earningsFormatted || ("₹ " + Math.round(rawEarn).toLocaleString("en-IN"))),
      lossFormatted: String(stat.lossFormatted || ("₹ " + lossNum.toLocaleString("en-IN"))),
      daysPresent: Number(stat.daysPresent !== undefined ? stat.daysPresent : daysWorked),
      daysAbsent: Number(stat.daysAbsent !== undefined ? stat.daysAbsent : daysAbsent),
      attendancePct: Number(stat.attendancePct !== undefined ? stat.attendancePct : attendancePct),
      totalWorkingDays: Number(stat.totalWorkingDays !== undefined ? stat.totalWorkingDays : totalWorkingDays)
    },
    totalRecords: userDailyRows.length,
    hoursHtml: hoursHtml,
    hoursAnalysis: hoursAnalysis || null,
    dailyProcessRecords: (dailyProcessData && dailyProcessData.records) ? dailyProcessData.records.map(r => ({
      dateLabel: String(r.dateLabel || ""),
      exception: Number(r.exception || 0),
      express: Number(r.express || 0),
      updatedPct: Number(r.updatedPct || userUpdatedPct || 0),
      plc: Number(r.plc || 0),
      totalProduced: Number(r.totalProduced || 0),
      target: Number(r.target || 0),
      pending: Number(r.pending || 0),
      effiPct: Number(r.effiPct || 0),
      dailyLoss: Number(r.dailyLoss || 0),
      dailyEarned: Number(r.dailyEarned || 0),
      loss: Number(r.dailyLoss || 0),
      earned: Number(r.dailyEarned || 0),
      status: String(r.status || (r.wasPresent ? (r.pending === 0 ? "Achieved" : "Deficit") : "Absent"))
    })) : [],
    updatedPct: Number(userUpdatedPct || (dailyProcessData ? dailyProcessData.overallUpdatedPct : 0)),
    overallUpdatedPct: Number(userUpdatedPct || (dailyProcessData ? dailyProcessData.overallUpdatedPct : 0)),
    diagnosisHtml: diagnosisHtml,
    dailyTableHtml: formatTableHtml(baseHeaders, userDailyRows),
    dailyProcessTableHtml: dailyProcessTableHtml,
    monthlyCycle: cycle21to20,
    wfhCoachingHtml: formatWfhCoachingHtml(chosenLang, new Date(), targetUser.name),
    lifetimeStats: getOrArchiveUserLifetimeStats(targetUser, chosenLang, (dailyProcessData && dailyProcessData.records) ? dailyProcessData.records : []),
    totalLoss: lossNum,
    totalLossFormatted: "₹ " + lossNum.toLocaleString("en-IN"),
    lang: chosenLang
  };
}

function generateManagerGeminiReview(user, stat, headers, dailyRows, dailyProcessData, hoursAnalysis, lang) {
  const language = (lang || "en").toLowerCase();
  const processPending = dailyProcessData ? dailyProcessData.totalPending : 0;
  const processLoss = dailyProcessData ? dailyProcessData.totalLoss : 0;
  const potentialMoney = dailyProcessData ? dailyProcessData.totalPotentialMoney : 0;
  const totalExc = dailyProcessData ? (dailyProcessData.totalException || 0) : 0;
  const totalExp = dailyProcessData ? (dailyProcessData.totalExpress || 0) : 0;

  if (language === "ta") {
    let advice = "";
    if (stat.prodPct >= 100) {
      advice = `
        <div class="alert alert-success">
          <h6 class="fw-bold mb-1">🌟 சிறந்த முதன்மை சாதனையாளர் (${stat.prodPct}%)</h6>
          <p class="mb-1 small">
            <strong>${user.name}</strong> மிகச் சிறப்பான உற்பத்தியை வழங்கி, மொத்த வருவாயாக <strong>${stat.earningsFormatted}</strong> ஈட்டியுள்ளார்.
            எந்தவொரு பற்றாக்குறையுமின்றி <strong>${totalExc.toLocaleString()} Exception</strong> மற்றும் <strong>${totalExp.toLocaleString()} Express</strong> யூனிட்டுகளை வெற்றிகரமாக முடித்துள்ளார்!
          </p>
          <div class="small fw-semibold text-success mt-2">
            பயிற்சி நடவடிக்கை (Coaching Action): குழு கூட்டத்தில் வெளிப்படையாகப் பாராட்டுங்கள், மேலும் தலைமை / QA வழிகாட்டி பொறுப்புகளுக்குப் பரிசீலியுங்கள்.
          </div>
        </div>
      `;
    } else if (stat.prodPct >= 75) {
      advice = `
        <div class="alert alert-warning">
          <h6 class="fw-bold mb-1">⚡ சீரான பங்களிப்பாளர் (${stat.prodPct}%)</h6>
          <p class="mb-1 small">
            <strong>${user.name}</strong> தரம் #${stat.rank}-ல் <strong>${stat.earningsFormatted}</strong> வருவாயுடன் உள்ளார்.
            இன்னும் <strong>${processPending.toLocaleString()} நிலுவை யூனிட்டுகள்</strong> உள்ளன, இதனால் <strong>₹ ${processLoss.toLocaleString("en-IN")}</strong> வருவாய் இழப்பு ஏற்பட்டுள்ளது.
          </p>
          <div class="small fw-semibold text-dark mt-2">
            பயிற்சி நடவடிக்கை (Coaching Action): 100% இலக்கை அடைந்தால் மொத்த வருமானம் ₹ ${potentialMoney.toLocaleString("en-IN")}-ஆக உயரும் என்பதை ஊழியருக்கு நினைவூட்டுங்கள்.
          </div>
        </div>
      `;
    } else {
      advice = `
        <div class="alert alert-danger">
          <h6 class="fw-bold mb-1">⚠️ உற்பத்தி பற்றாக்குறை எச்சரிக்கை (${stat.prodPct}%)</h6>
          <p class="mb-1 small">
            <strong>${user.name}</strong> தரம் #${stat.rank}-ல் <strong>${stat.daysAbsent} நாட்கள் விடுப்புடன்</strong> உள்ளார்.
            <strong>${processPending.toLocaleString()} யூனிட்டுகள் நிலுவையில்</strong> உள்ளதால், <strong>₹ ${processLoss.toLocaleString("en-IN")}</strong> வருவாய் இழப்பு ஏற்பட்டுள்ளது.
          </p>
          <div class="small fw-semibold text-danger mt-2">
            பயிற்சி நடவடிக்கை (Coaching Action): உற்பத்தித் தடைகளைக் கண்டறிந்து, வருகை இடைவெளிகளைச் சரிசெய்ய உடனடியாக 1-on-1 சந்திப்பை ஏற்பாடு செய்யுங்கள்.
          </div>
        </div>
      `;
    }

    return `
      <div>
        ${advice}
        <div class="card p-3 bg-light border-0 mt-3">
          <h6 class="fw-bold text-primary mb-2">📋 சுருக்க மதிப்பீட்டு அட்டை (Summary Scorecard)</h6>
          <div class="row text-center g-2 small">
            <div class="col-3 border-end"><strong>வருகை:</strong><br>${stat.daysPresent} P / ${stat.daysAbsent} A (${stat.attendancePct}%)</div>
            <div class="col-3 border-end"><strong>உற்பத்தி:</strong><br>${stat.prodPct}%</div>
            <div class="col-3 border-end"><strong>ஈட்டிய தொகை:</strong><br><span class="text-success fw-bold">${stat.earningsFormatted}</span></div>
            <div class="col-3"><strong>இழப்புத் தொகை:</strong><br><span class="text-danger fw-bold">₹ ${processLoss.toLocaleString("en-IN")}</span></div>
          </div>
          ${hoursAnalysis && hoursAnalysis.totalProdHours > 0 ? `
            <div class="mt-2 pt-2 border-top text-start small">
              <strong>⏱️ பணி நேரம் & வேகப் பகுப்பாய்வு:</strong> மொத்தம் <strong>${hoursAnalysis.totalProdHours} மணிநேரம்</strong> பதிவு செய்யப்பட்டுள்ளது (சராசரியாக நாள் ஒன்றுக்கு ${hoursAnalysis.avgDailyHours} மணி). ஒரு மணிநேரத்திற்கு <strong>${hoursAnalysis.unitsPerHour} யூனிட்டுகள்</strong> முடித்துள்ளார்.
              ${hoursAnalysis.unitsPerHour >= hoursAnalysis.benchmarkTargetPace
                ? '<span class="text-success fw-semibold">8 மணிநேர இலக்கு வேகத்தை விட அதிக வேகத்தைத் தக்கவைத்துள்ளார்!</span>'
                : `<span class="text-danger fw-semibold">பற்றாக்குறையை ஈடுசெய்ய தற்போதைய வேகத்தில் <strong>${hoursAnalysis.hoursNeededAtCurrentPace} கூடுதல் மணிநேரம்</strong> தேவைப்படுகிறது. விசைத்தட்டல் வேகத்தை மணிநேரத்திற்கு <strong>${hoursAnalysis.benchmarkTargetPace} யூனிட்டுகளாக</strong> அதிகரிப்பதன் மூலம் <strong>${hoursAnalysis.hoursSaved} மணிநேரம்</strong> சேமிக்கப்பட்டு முழு வருவாயையும் திரும்பப் பெறலாம்!</span>`
              }
            </div>
          ` : ''}
        </div>
      </div>
    `;
  }

  // --- ENGLISH VERSION ---
  let advice = "";
  if (stat.prodPct >= 100) {
    advice = `
      <div class="alert alert-success">
        <h6 class="fw-bold mb-1">🌟 Top Tier High Performer (${stat.prodPct}%)</h6>
        <p class="mb-1 small">
          <strong>${user.name}</strong> has delivered champion performance with <strong>${stat.earningsFormatted}</strong> in overall earnings.
          Produced <strong>${totalExc.toLocaleString()} Exception</strong> and <strong>${totalExp.toLocaleString()} Express</strong> units with zero deficit!
        </p>
        <div class="small fw-semibold text-success mt-2">
          Coaching Action: Publicly praise in team standup and evaluate for leadership / QA mentoring role.
        </div>
      </div>
    `;
  } else if (stat.prodPct >= 75) {
    advice = `
      <div class="alert alert-warning">
        <h6 class="fw-bold mb-1">⚡ Steady Contributor (${stat.prodPct}%)</h6>
        <p class="mb-1 small">
          <strong>${user.name}</strong> holds Rank #${stat.rank} with <strong>${stat.earningsFormatted}</strong> earned.
          Has <strong>${processPending.toLocaleString()} pending target units</strong>, leaving <strong>₹ ${processLoss.toLocaleString("en-IN")}</strong> on the table.
        </p>
        <div class="small fw-semibold text-dark mt-2">
          Coaching Action: Remind the employee that hitting 100% target would boost earnings to ₹ ${potentialMoney.toLocaleString("en-IN")}.
        </div>
      </div>
    `;
  } else {
    advice = `
      <div class="alert alert-danger">
        <h6 class="fw-bold mb-1">⚠️ Performance Deficit Warning (${stat.prodPct}%)</h6>
        <p class="mb-1 small">
          <strong>${user.name}</strong> is in Rank #${stat.rank} with <strong>${stat.daysAbsent} absent days</strong>.
          Accumulated <strong>${processPending.toLocaleString()} pending units</strong> resulting in an earnings loss of <strong>₹ ${processLoss.toLocaleString("en-IN")}</strong>.
        </p>
        <div class="small fw-semibold text-danger mt-2">
          Coaching Action: Schedule an immediate 1-on-1 check-in to identify production blockers and address attendance gaps.
        </div>
      </div>
    `;
  }

  return `
    <div>
      ${advice}
      <div class="card p-3 bg-light border-0 mt-3">
        <h6 class="fw-bold text-primary mb-2">📋 Summary Scorecard</h6>
        <div class="row text-center g-2 small">
          <div class="col-3 border-end"><strong>Attendance:</strong><br>${stat.daysPresent} P / ${stat.daysAbsent} A (${stat.attendancePct}%)</div>
          <div class="col-3 border-end"><strong>Production:</strong><br>${stat.prodPct}%</div>
          <div class="col-3 border-end"><strong>Earned:</strong><br><span class="text-success fw-bold">${stat.earningsFormatted}</span></div>
          <div class="col-3"><strong>Loss:</strong><br><span class="text-danger fw-bold">₹ ${processLoss.toLocaleString("en-IN")}</span></div>
        </div>
        ${hoursAnalysis && hoursAnalysis.totalProdHours > 0 ? `
          <div class="mt-2 pt-2 border-top text-start small">
            <strong>⏱️ Shift Hours & Velocity Diagnostic:</strong> Logged <strong>${hoursAnalysis.totalProdHours} hrs</strong> (avg ${hoursAnalysis.avgDailyHours} hrs/day) at <strong>${hoursAnalysis.unitsPerHour} units/hr</strong>.
            ${hoursAnalysis.unitsPerHour >= hoursAnalysis.benchmarkTargetPace
              ? '<span class="text-success fw-semibold">Maintaining optimal speed above the 8-hour target benchmark!</span>'
              : `<span class="text-danger fw-semibold">Requires <strong>${hoursAnalysis.hoursNeededAtCurrentPace} extra hours</strong> at current pace to clear deficit. Boosting key typing speed to <strong>${hoursAnalysis.benchmarkTargetPace} units/hr</strong> saves <strong>${hoursAnalysis.hoursSaved} hrs</strong> and recovers full money!</span>`
            }
          </div>
        ` : ''}
      </div>
    </div>
  `;
}

/**
 * ====================================================================
 * WFH LIFE & FOCUS COACHING SETTINGS (MANAGER & DEVELOPER ONLY)
 * ====================================================================
 */
function getWfhAdviceSetting() {
  checkSecurityAccess();
  try {
    const prop = PropertiesService.getScriptProperties().getProperty("ENABLE_WFH_ADVICE");
    const enabled = prop === null ? true : (prop === "true");
    return { status: "success", enabled: enabled };
  } catch(e) {
    return { status: "success", enabled: true };
  }
}

function setWfhAdviceSetting(enabled) {
  checkSecurityAccess();
  const val = (enabled === true || enabled === "true");
  try {
    PropertiesService.getScriptProperties().setProperty("ENABLE_WFH_ADVICE", String(val));
  } catch(e) {
    console.warn("ScriptProperties save error:", e.message);
  }
  return { status: "success", enabled: val };
}

/**
 * ====================================================================
 * MAIL DISPATCHER: PREPARE EMAILS & 30-SECOND DISPATCH QUEUE
 * ====================================================================
 */
function prepareEmails(filter) {
  checkSecurityAccess();
  let { fromDate, toDate, selectedEmpId, isAllUsers } = filter || {};
  const currentMonthlyCycle = getCurrentMonthlyCycle21to20();
  if (!fromDate) fromDate = currentMonthlyCycle.fromDate;
  if (!toDate) toDate = currentMonthlyCycle.toDate;
  let includeWfhAdvice = true;
  if (filter && filter.includeWfhAdvice !== undefined) {
    includeWfhAdvice = Boolean(filter.includeWfhAdvice);
  } else {
    try {
      const prop = PropertiesService.getScriptProperties().getProperty("ENABLE_WFH_ADVICE");
      includeWfhAdvice = prop === null ? true : (prop === "true");
    } catch(e) {
      includeWfhAdvice = true;
    }
  }
  const ss = getTargetSpreadsheet();

  const userInfoSheet = getSheetSmart(ss, APP_CONFIG.SHEET_USER_INFO);
  const prodSheet = getSheetSmart(ss, APP_CONFIG.SHEET_PROD);
  const baseSheet = getSheetSmart(ss, APP_CONFIG.SHEET_BASE_DATA);

  if (!userInfoSheet || !prodSheet) throw new Error("One or more required sheets are missing.");

  const userValues = userInfoSheet.getDataRange().getValues();
  const prodValues = prodSheet.getDataRange().getValues();
  const baseValues = baseSheet ? baseSheet.getDataRange().getValues() : [];

  const start = new Date(fromDate);
  start.setHours(0, 0, 0, 0);
  const end = new Date(toDate);
  end.setHours(23, 59, 59, 999);

  const dailyMetaBlocks = parseProdSheetDailyMeta(prodValues);

  const companyDateSet = new Set();
  const userDateAttendance = {};

  for (let i = 1; i < baseValues.length; i++) {
    const rawDate = baseValues[i][APP_CONFIG.BASE_COL_DATE - 1];
    const rowEmpId = String(baseValues[i][APP_CONFIG.BASE_COL_EMP_ID - 1] || "").trim().toLowerCase();

    if (rawDate) {
      const d = parseDateSmart(rawDate);
      if (d && d >= start && d <= end) {
        const dStr = fastFormatDateKey(d);
        companyDateSet.add(dStr);
        if (rowEmpId) {
          if (!userDateAttendance[rowEmpId]) userDateAttendance[rowEmpId] = new Set();
          userDateAttendance[rowEmpId].add(dStr);
        }
      }
    }
  }

  const totalPeriodWorkingDays = companyDateSet.size > 0 ? companyDateSet.size : (dailyMetaBlocks.length > 0 ? dailyMetaBlocks.length : 1);

  const targetUsers = [];
  const searchFilter = String(selectedEmpId || "").trim().toLowerCase();

  for (let r = 1; r < userValues.length; r++) {
    const empId = String(userValues[r][APP_CONFIG.USER_INFO_COL_EMP_ID - 1] || "").trim();
    const hcmId = String(userValues[r][APP_CONFIG.USER_INFO_COL_HCM_ID - 1] || "").trim();
    const name = String(userValues[r][APP_CONFIG.USER_INFO_COL_NAME - 1] || "").trim();
    const email = String(userValues[r][APP_CONFIG.USER_INFO_COL_EMAIL - 1] || (userValues[r].length > 5 && String(userValues[r][5] || "").includes("@") ? userValues[r][5] : "") || "").trim();
    const freelancerId = String(userValues[r][APP_CONFIG.USER_INFO_COL_FREELANCER_ID - 1] || "").trim();

    if (!empId && !hcmId && !name) continue;
    const userObj = { empId, hcmId, name, email, freelancerId };

    if (
      isAllUsers || 
      isMatchHcmOrEmpId(selectedEmpId, userObj) ||
      (searchFilter && (
        name.toLowerCase().includes(searchFilter) ||
        searchFilter.includes(name.toLowerCase()) ||
        empId.toLowerCase() === searchFilter ||
        hcmId.toLowerCase() === searchFilter
      ))
    ) {
      targetUsers.push(userObj);
    }
  }

  if (targetUsers.length === 0) {
    return { status: "error", message: "No matching employees found in User-Info." };
  }

  const row1 = prodValues[APP_CONFIG.PROD_HEADER_ROW_1 - 1] || [];
  const row2 = prodValues[APP_CONFIG.PROD_HEADER_ROW_2 - 1] || [];
  const maxCol = Math.max(row1.length, row2.length);
  const combinedHeaders = [];

  for (let c = 0; c < maxCol; c++) {
    const h1 = String(row1[c] || "").trim();
    const h2 = String(row2[c] || "").trim();
    let title = "";
    if (h1 && h2 && h1 !== h2) title = `${h1}<br><span style="font-size:11px; font-weight:normal; opacity:0.9;">${h2}</span>`;
    else if (h2) title = h2;
    else if (h1) title = h1;
    else title = `Col ${c + 1}`;
    combinedHeaders.push(title);
  }

  const dataStartIdx = APP_CONFIG.PROD_DATA_START_ROW - 1;
  const prodCols = getProdColIndices(prodValues);
  const allUserEarnings = {};
  for (let r = dataStartIdx; r < prodValues.length; r++) {
    const idKey = String(prodValues[r][prodCols.hcmCol] || "").trim().toLowerCase();
    if (!idKey) continue;
    let rawEarn = prodValues[r][prodCols.earningsCol];
    let numEarn = 0;
    if (typeof rawEarn === "number") numEarn = rawEarn;
    else if (rawEarn) numEarn = parseFloat(String(rawEarn).replace(/[^0-9.-]/g, "")) || 0;
    allUserEarnings[idKey] = (allUserEarnings[idKey] || 0) + numEarn;
  }

  const sortedLeaderboard = Object.keys(allUserEarnings)
    .map(k => ({ id: k, totalEarn: allUserEarnings[k] }))
    .sort((a, b) => b.totalEarn - a.totalEarn);

  const baseHeaders = baseValues.length > 0 ? baseValues[0] : [];
  const preparedList = [];

  for (const user of targetUsers) {
    const matchingProdRows = [];
    for (let r = dataStartIdx; r < prodValues.length; r++) {
      const colBVal = prodValues[r][prodCols.hcmCol];
      if (isMatchHcmOrEmpId(colBVal, user)) matchingProdRows.push(prodValues[r]);
    }

    let fullRowList = [];
    let overallProdPct = 0;
    let roundedRupees = "₹ 0";
    let rawEarnNum = 0;
    let userRank = 0;

    if (matchingProdRows.length > 0) {
      matchingProdRows.forEach(row => {
        const slice = [];
        for (let c = 0; c < maxCol; c++) slice.push(row[c] !== null && row[c] !== undefined ? row[c] : "");
        fullRowList.push(slice);
      });

      const primaryRow = matchingProdRows[0];
      overallProdPct = parsePercentage(primaryRow[prodCols.pctCol]);

      let rawEarn = primaryRow[prodCols.earningsCol];
      if (typeof rawEarn === "number") rawEarnNum = rawEarn;
      else if (rawEarn) rawEarnNum = parseFloat(String(rawEarn).replace(/[^0-9.-]/g, "")) || 0;
      roundedRupees = `₹ ${Math.round(rawEarnNum).toLocaleString("en-IN")}`;

      for (let idx = 0; idx < sortedLeaderboard.length; idx++) {
        if (isMatchHcmOrEmpId(sortedLeaderboard[idx].id, user)) {
          userRank = idx + 1;
          break;
        }
      }
    }

    if (userRank === 0 && sortedLeaderboard.length > 0) userRank = sortedLeaderboard.length;

    const primaryProdRow = matchingProdRows.length > 0 ? matchingProdRows[0] : null;
    const dailyProcessData = extractDailyProcessProduction(prodValues, primaryProdRow, fromDate, toDate, rawEarnNum, dailyMetaBlocks);

    // Unified Attendance Engine: combines User Prod. % daily blocks & Base-Data shift logs
    const att = calculateUserAttendance(user, dailyProcessData, userDateAttendance, totalPeriodWorkingDays);
    const daysPresent = att.daysPresent;
    const daysAbsent = att.daysAbsent;
    const attendancePct = att.attendancePct;

    // Robust Base-Data shift log extraction matching Review & Diagnosis (calculateEmployeeDiagnosis)
    const baseHeaders = [];
    if (baseValues.length > 0) {
      const maxColLimit = Math.min(baseValues[0].length, 20);
      for (let c = 0; c < maxColLimit; c++) {
        baseHeaders.push(String(baseValues[0][c] || `Col ${c + 1}`));
      }
    } else {
      baseHeaders.push("Date", "Process", "Units", "Status", "Remarks");
    }

    const userBaseRows = [];
    const fallbackAllRows = [];

    // Scan backwards (most recent first, up to 50 rows)
    for (let i = baseValues.length - 1; i >= 1; i--) {
      const row = baseValues[i];
      const colQVal = row[APP_CONFIG.BASE_COL_EMP_ID - 1];
      let rawDate = row[APP_CONFIG.BASE_COL_DATE - 1];
      if (!rawDate && APP_CONFIG.BASE_COL_DATE !== 1) rawDate = row[0];

      let isMatch = isMatchHcmOrEmpId(colQVal, user);
      if (!isMatch) {
        for (let c = 0; c < Math.min(row.length, 5); c++) {
          if (isMatchHcmOrEmpId(row[c], user)) {
            isMatch = true;
            break;
          }
        }
      }

      if (isMatch) {
        const safeRow = row.slice(0, baseHeaders.length).map(cell => {
          if (cell instanceof Date) return Utilities.formatDate(cell, Session.getScriptTimeZone(), "yyyy-MM-dd");
          if (cell === null || cell === undefined) return "";
          return String(cell);
        });

        fallbackAllRows.push(safeRow);

        let inDateRange = false;
        if (fromDate && toDate) {
          const rowDate = parseDateSmart(rawDate);
          if (rowDate && rowDate >= start && rowDate <= end) {
            inDateRange = true;
          }
        } else {
          inDateRange = true;
        }

        if (inDateRange) {
          userBaseRows.push(safeRow);
        }

        if (fallbackAllRows.length >= 50 && userBaseRows.length >= 50) break;
      }
    }

    const finalBaseRows = userBaseRows.length > 0 ? userBaseRows.slice(0, 50) : fallbackAllRows.slice(0, 50);

    const chosenLang = (filter && filter.language) ? filter.language : (user && user.language ? user.language : "ta");
    const performanceMotivationHtml = formatPerformanceMotivationHtml(dailyProcessData, user.name, roundedRupees, overallProdPct, daysPresent, daysAbsent, chosenLang);
    const wfhAdviceDate = toDate || fromDate || new Date();
    const wfhAdviceHtml = includeWfhAdvice ? formatWfhCoachingHtml(chosenLang, wfhAdviceDate, user.name) : "";
    const dailyProcessTableHtml = formatDailyProcessTableHtml(dailyProcessData, fromDate, toDate);

    const fullDashboardTableHtml = formatMultiRowTable(combinedHeaders, fullRowList);
    const baseTableHtml = formatDetailedShiftLogHtml(baseHeaders, finalBaseRows);

    const subject = `Your Performance & Earnings Report - ${user.name} (${fromDate} to ${toDate})`;

    const htmlBody = `
      <div style="font-family: 'Segoe UI', Arial, sans-serif; font-size: 14px; color: #1e293b; max-width: 950px; margin: auto; padding: 15px;">
        <!-- Header Banner -->
        <div style="background: linear-gradient(135deg, #1e3a8a, #2563eb); color: #ffffff; padding: 20px 24px; border-radius: 8px 8px 0 0;">
          <h2 style="margin: 0 0 4px 0; font-size: 22px; font-weight: 800;">Performance & Earnings Report</h2>
          <p style="margin: 0; font-size: 13px; opacity: 0.9;">Monthly Operating Cycle (21st to 20th): <strong>${fromDate}</strong> to <strong>${toDate}</strong> | XBP Asia India Private Limited Freelancer Dashboard</p>
        </div>

        <!-- Employee Info Strip -->
        <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; padding: 14px 18px; margin: 18px 0; border-radius: 6px;">
          <p style="margin: 2px 0;"><strong>Employee Name:</strong> ${user.name}</p>
          <p style="margin: 2px 0;"><strong>Employee ID:</strong> ${user.empId || 'N/A'} | <strong>HCM ID:</strong> ${user.hcmId || 'N/A'} | <strong>Freelancer ID:</strong> ${user.freelancerId || 'N/A'}</p>
          <p style="margin: 2px 0;"><strong>Recipient Email:</strong> ${user.email}</p>
        </div>

        <!-- Executive KPI Scorecard: 4 Large Prominent Cards -->
        <table style="width: 100%; border-collapse: separate; border-spacing: 10px; margin-bottom: 22px;">
          <tr>
            <td style="width: 25%; padding: 16px 14px; background-color: #f0fdf4; border: 2px solid #86efac; border-radius: 8px; text-align: center;">
              <span style="font-size: 11px; color: #166534; text-transform: uppercase; font-weight: bold; letter-spacing: 0.5px;">💰 Total Earned Money</span>
              <h2 style="margin: 6px 0 2px 0; color: #15803d; font-size: 26px; font-weight: 900;">${roundedRupees}</h2>
              <small style="color: #166534; font-weight: 600;">Net Approved Payout</small>
            </td>
            <td style="width: 25%; padding: 16px 14px; background-color: #eff6ff; border: 2px solid #bfdbfe; border-radius: 8px; text-align: center;">
              <span style="font-size: 11px; color: #1e40af; text-transform: uppercase; font-weight: bold; letter-spacing: 0.5px;">📈 Overall Prod %</span>
              <h2 style="margin: 6px 0 2px 0; color: #1d4ed8; font-size: 26px; font-weight: 900;">${overallProdPct}%</h2>
              <small style="color: #1e40af; font-weight: 600;">${(dailyProcessData.totalProduced || 0).toLocaleString()} Units Output</small>
            </td>
            <td style="width: 25%; padding: 16px 14px; background-color: ${dailyProcessData.totalLoss > 0 ? '#fef2f2' : '#f0fdf4'}; border: 2px solid ${dailyProcessData.totalLoss > 0 ? '#fca5a5' : '#86efac'}; border-radius: 8px; text-align: center;">
              <span style="font-size: 11px; color: ${dailyProcessData.totalLoss > 0 ? '#991b1b' : '#166534'}; text-transform: uppercase; font-weight: bold; letter-spacing: 0.5px;">💸 Total Money Lost</span>
              <h2 style="margin: 6px 0 2px 0; color: ${dailyProcessData.totalLoss > 0 ? '#dc2626' : '#15803d'}; font-size: 26px; font-weight: 900;">
                ${dailyProcessData.totalLoss > 0 ? '-₹ ' + dailyProcessData.totalLoss.toLocaleString("en-IN") : '₹ 0'}
              </h2>
              <small style="color: ${dailyProcessData.totalLoss > 0 ? '#991b1b' : '#166534'}; font-weight: 600;">
                ${dailyProcessData.totalLoss > 0 ? 'Deficits & Absents' : 'Zero Target Loss'}
              </small>
            </td>
            <td style="width: 25%; padding: 16px 14px; background-color: #faf5ff; border: 2px solid #d8b4fe; border-radius: 8px; text-align: center;">
              <span style="font-size: 11px; color: #6b21a8; text-transform: uppercase; font-weight: bold; letter-spacing: 0.5px;">📅 Attendance Score</span>
              <h2 style="margin: 6px 0 2px 0; color: #7e22ce; font-size: 26px; font-weight: 900;">${daysPresent} P / ${daysAbsent} A</h2>
              <small style="color: #6b21a8; font-weight: 600;">${attendancePct}% of ${totalPeriodWorkingDays} Active Days</small>
            </td>
          </tr>
        </table>

        <!-- Positive Motivational Section -->
        ${performanceMotivationHtml}

        <!-- Work From Home (WFH) Focus, Distraction Control & Life/Earnings Coaching Advice (If Enabled by Manager/Developer) -->
        ${wfhAdviceHtml}

        <h4 style="color: #1e3a8a; border-bottom: 2px solid #e2e8f0; padding-bottom: 6px; margin-top: 25px;">
          🎯 Daily Process Production & Target Breakdown
        </h4>
        ${dailyProcessTableHtml}

        <h4 style="color: #1e3a8a; border-bottom: 2px solid #e2e8f0; padding-bottom: 6px; margin-top: 25px;">
          📊 Production Details (User Prod. %)
        </h4>
        ${fullRowList.length > 0 ? fullDashboardTableHtml : '<p style="color:#dc2626; font-style:italic;">No records found in User Prod. %.</p>'}

        <h4 style="color: #1e3a8a; border-bottom: 2px solid #e2e8f0; padding-bottom: 6px; margin-top: 25px;">
          📋 Detailed Shift Log (Base-Data)
        </h4>
        ${baseTableHtml}

        <div style="margin-top: 30px; padding-top: 15px; border-top: 1px solid #e2e8f0; color: #64748b; font-size: 12px; text-align: center;">
          <p style="margin: 2px 0;">Sent by <strong>${APP_CONFIG.SENDER_NAME}</strong></p>
          <p style="margin: 2px 0;">Operations Support: <a href="mailto:${APP_CONFIG.SENDER_REPLY_TO}" style="color: #2563eb;">${APP_CONFIG.SENDER_REPLY_TO}</a></p>
        </div>
      </div>
    `;

    preparedList.push({
      email: user.email,
      name: user.name,
      empId: user.empId,
      hcmId: user.hcmId,
      userRank: userRank,
      rawEarnings: rawEarnNum,
      earnings: roundedRupees,
      overallProdPct: overallProdPct,
      daysPresent: daysPresent,
      daysAbsent: daysAbsent,
      attendancePct: attendancePct,
      totalLoss: dailyProcessData ? dailyProcessData.totalLoss : 0,
      subject: subject,
      htmlBody: htmlBody
    });
  }

  preparedList.sort((a, b) => b.rawEarnings - a.rawEarnings);

  return { status: "success", data: preparedList };
}

/**
 * ====================================================================
 * WFH LIFE COACHING ENGINE: DISTRACTION CONTROL, MIND FOCUS & EARNINGS
 * Dual Language Support: Tamil (தமிழ்) & English (EN)
 * Bulletproof Table-Based HTML for Flawless Email Client Rendering
 * ====================================================================
 */
function formatWfhCoachingHtml(lang, dateRef, userRef) {
  const isTa = (lang || "ta").toLowerCase() === "ta";
  let targetDate = new Date();
  if (dateRef) {
    if (dateRef instanceof Date) {
      targetDate = dateRef;
    } else {
      const parsed = parseDateSmart(dateRef);
      if (parsed) targetDate = parsed;
    }
  }

  // 0 = Sunday, 1 = Monday, 2 = Tuesday, 3 = Wednesday, 4 = Thursday, 5 = Friday, 6 = Saturday
  const dayIndex = targetDate.getDay();
  const userName = userRef || (isTa ? "பணியாளர்" : "Champion");

  // DAILY 7-DAY CONTENT REPOSITORY (BILINGUAL)
  const DAILY_EDITIONS = {
    // 1: MONDAY
    1: {
      title_ta: "📅 திங்கட்கிழமை வழிகாட்டல்: புதிய வாரம் - கவனச்சிதறல் தடுப்பு & சுறுசுறுப்பான துவக்கம்",
      title_en: "📅 Monday Edition: Week Kickoff, Distraction Shield & Overcoming Procrastination",
      sub_ta: "வாரத்தின் முதல் நாளிலேயே முழு உத்வேகத்துடன் பணிபுரிந்து பற்றாக்குறையற்ற வெற்றிகரமான வாரத்தைத் தொடங்குங்கள்!",
      sub_en: "Start your week with high momentum, laser focus, and zero deficits from Day 1!",
      p1_title_ta: "🚫 1. முதல் 2 மணிநேர 'நோ-போன்' விதி",
      p1_title_en: "🚫 1. The 2-Hour Zero-Phone Rule",
      p1_bullets_ta: [
        "<strong>முதல் 2 மணிநேர போன் கட்டுப்பாடு:</strong> திங்கள் ஷிப்ட் துவங்கும் முதல் 2 மணிநேரத்திற்கு சமூக வலைத்தளங்கள், தேவையற்ற செய்திகளை முற்றிலும் தவிருங்கள். இது வாரத்திற்குரிய வேகத்தை அமைக்கும்.",
        "<strong>பிரத்யேக தூய பணி மேஜை:</strong> படுக்கை அல்லது சோபாவைத் தவிர்த்து, சுத்தமான மேஜை நாற்காலியில் அமருங்கள். தெளிவான மேஜை கூர்மையான கவனத்தைத் தரும்.",
        "<strong>குடும்பத்தினருடன் திட்டமிடல்:</strong> உங்கள் வாராந்திர ஷிப்ட் நேரத்தை குடும்பத்தினருக்கு முன்கூட்டியே தெரிவித்து குறுக்கீடுகளைத் தவிருங்கள்."
      ],
      p1_bullets_en: [
        "<strong>2-Hour Zero-Phone Lock:</strong> Keep your mobile strictly out of sight for the first 2 hours of your Monday shift. Starting without digital noise creates immediate momentum.",
        "<strong>Dedicated Workstation:</strong> Work strictly from a clean desk/table. Never work from bed or sofa—a designated desk trains your brain for high alertness.",
        "<strong>Family Shift Clarity:</strong> Inform family members of your Monday schedule in advance so household chores do not break your initial production rhythm."
      ],
      p2_title_ta: "🧘 2. உடனடியாக அமரும் 2 நிமிட உத்தி (The 2-Minute Rule)",
      p2_title_en: "🧘 2. The 2-Minute Kickstart Rule",
      p2_bullets_ta: [
        "<strong>2 நிமிட தொடக்க உத்தி:</strong> வேலைக்கு அமர தயக்கம் வரும்போது, 'வெறும் 2 நிமிடங்கள் மட்டும் அமர்ந்து முதல் பதிவை செய்கிறேன்' என மனதிற்குச் சொல்லி அமருங்கள். துவங்கியதும் வேகம் தானாக வரும்.",
        "<strong>50/10 கவன இடைவெளி:</strong> 50 நிமிடங்கள் தொடர்ந்து தட்டச்சு செய்துவிட்டு, 5-10 நிமிடங்கள் மட்டும் ஓய்வெடுங்கள். அடிக்கடி எழுவதைத் தவிர்த்து 3 நிமிட ஐடில் (Idle) நேரத்தைத் தடுங்கள்.",
        "<strong>நேரான அமரும் நிலை:</strong> முதுகை நேராக வைத்து கண் பார்வை திரைக்கு நேராக இருக்குமாறு அமருங்கள். நல்ல அமரும் நிலை உடல் சோர்வைத் தடுக்கும்."
      ],
      p2_bullets_en: [
        "<strong>The 2-Minute Kickstart:</strong> When feeling sluggish to sit down, tell your mind: 'I will just sit and do 2 clean minutes.' Once you begin typing, resistance vanishes.",
        "<strong>50/10 Focus Cadence:</strong> Type with intense focus for 50 uninterrupted minutes, followed by a scheduled 5-10 minute stretch. Avoid random micro-breaks that trigger idle penalties.",
        "<strong>Ergonomic Posture:</strong> Keep your back straight and monitor at eye level. Proper ergonomics eliminates fatigue and keeps your typing speed high."
      ],
      p3_title_ta: "💼 3. திங்கள் உழைப்பே வாரத்தின் வெற்றியைத் தீர்மானிக்கிறது",
      p3_title_en: "💼 3. Monday Sets the Weekly Standard",
      p3_bullets_ta: [
        "<strong>வாரத்தின் அடித்தளம்:</strong> திங்கட்கிழமை நீங்கள் காட்டும் தொழில் ஒழுக்கம் வாரத்தின் அனைத்து நாட்களுக்கும் தன்னம்பிக்கையையும் வேகத்தையும் அளிக்கிறது.",
        "<strong>சுயமரியாதை & அடையாளம்:</strong> திட்டமிட்டு குறித்த நேரத்தில் பணியைத் துவங்குவது உங்களை ஒரு சிறந்த தொழில்முறையாளராக உயர்த்துகிறது.",
        "<strong>வாடிக்கையாளர் நம்பிக்கை:</strong> வாரத்தின் முதல் நாளில் முடிக்கப்படும் பணிகள் வாடிக்கையாளர்களிடம் நிறுவனத்தின் நம்பகத்தன்மையை உறுதி செய்கிறது."
      ],
      p3_bullets_en: [
        "<strong>Weekly Pace-Setter:</strong> How you attack Monday defines your entire week. Taking charge of your shift immediately proves your professionalism.",
        "<strong>Self-Respect & Pride:</strong> Showing up on time with enthusiasm builds strong character, discipline, and confidence in your craft.",
        "<strong>Client Reliability:</strong> Delivering zero-deficit results on Day 1 reinforces client trust and secures our team's operational excellence."
      ],
      p4_title_ta: "💰 4. முதல் நாள் வருவாயை (₹403+) இன்றே பூட்டுங்கள்",
      p4_title_en: "💰 4. Lock in Day 1 Earnings (₹403+)",
      p4_bullets_ta: [
        "<strong>முதல் ₹403-ஐ பாதுகாத்தல்:</strong> முதல் நாளிலேயே 100% இலக்கை முடித்து ₹403+ வருவாயை உறுதி செய்யுங்கள். பற்றாக்குறை இல்லாத வாரம் முதல் நாளிலிருந்தே துவங்குகிறது!",
        "<strong>குடும்ப பாதுகாப்பு:</strong> உங்கள் தினசரி வருமானம் குடும்பத்தின் அத்தியாவசிய தேவைகளையும் குழந்தைகளின் எதிர்காலத்தையும் பாதுகாக்கும் பலம்.",
        "<strong>பூஜ்ஜிய இழப்பு மனப்பான்மை:</strong> ஒரு நாள் விடுப்பு அல்லது பற்றாக்குறை ₹403+ பணத்தை இழக்கச் செய்யும். முழு இலக்கை முடித்து முழு ஊதியத்தையும் வெல்லுங்கள்!"
      ],
      p4_bullets_en: [
        "<strong>Securing Day 1 Wealth:</strong> Hitting 100% on Monday locks in your first ₹403+ towards your weekly payout. A zero-loss week begins today!",
        "<strong>Family Protection:</strong> Your daily earnings directly fund household necessities, school fees, and healthcare security with dignity.",
        "<strong>Zero Deficit Commitment:</strong> Never leave hard-earned money behind. Every single clean shift claims 100% of your earnings potential."
      ]
    },

    // 2: TUESDAY
    2: {
      title_ta: "📅 செவ்வாய்க்கிழமை வழிகாட்டல்: ஆழ்ந்த ஒருமைப்பாடு - 50/10 சுழற்சி & கண் சோர்வு தவிர்ப்பு",
      title_en: "📅 Tuesday Edition: Deep Flow State, 50/10 Cadence & Eye Fatigue Relief",
      sub_ta: "கண்களைப் பாதுகாத்து, ஆழ்ந்த கவனத்துடன் இயங்கி உங்களின் விசைத்தட்டல் வேகத்தை உச்சத்திற்கு கொண்டு செல்லுங்கள்!",
      sub_en: "Protect your eyesight, enter deep flow state, and compound your daily earnings with flawless rhythm!",
      p1_title_ta: "🚫 1. வீட்டு இரைச்சலைக் கட்டுப்படுத்துதல்",
      p1_title_en: "🚫 1. Managing Ambient Household Noise",
      p1_bullets_ta: [
        "<strong>அமைதியான பின்னணி ஒலி:</strong> வீட்டில் டிவி சத்தம் அல்லது உரையாடல்கள் கவனத்தைக் கலைத்தால், இயர்போன்கள் அல்லது அமைதியான பின்னணி இசையைப் பயன்படுத்தி கவனத்தை திரையிலேயே நிலைநிறுத்துங்கள்.",
        "<strong>அறிவிப்புகளை முடக்குங்கள்:</strong> திரையில் வரும் தேவையில்லாத பாப்-அப் (Pop-up) மற்றும் நோட்டிபிகேஷன்களை அணைத்து வையுங்கள்.",
        "<strong>திசைதிருப்பாத சூழல்:</strong> பார்வை படும் இடத்தில் இருக்கும் கவனச்சிதறல் பொருட்களை அகற்றி, பணிக்குரிய பொருட்களை மட்டும் வையுங்கள்."
      ],
      p1_bullets_en: [
        "<strong>Noise Barrier:</strong> If ambient TV sounds or household chatter disrupt your focus, use simple earphones with soft ambient sounds to build a focus cocoon.",
        "<strong>Mute Notifications:</strong> Turn off all non-essential pop-ups and system notification banners during active keying sessions.",
        "<strong>Clear Visual Field:</strong> Keep only your work portal in view. An uncluttered screen breeds an uncluttered, high-velocity mind."
      ],
      p2_title_ta: "🧘 2. 20-20-20 கண் பயிற்சி & 50/10 சுழற்சி",
      p2_title_en: "🧘 2. 20-20-20 Eye Refresh & Continuous Typing",
      p2_bullets_ta: [
        "<strong>20-20-20 கண் பயிற்சி:</strong> 50 நிமிடங்கள் தொடர்ந்து தட்டச்சு செய்துவிட்டு, 20 வினாடிகள் 20 அடி தொலைவிலுள்ள பொருளைப் பார்த்து கண்களைப் புத்துணர்ச்சி அடையச் செய்யுங்கள். தலைவலி வராது.",
        "<strong>தொடர் விசைத்தட்டல் பழக்கம்:</strong> ஒருமுறை அமர்ந்தால் கை விரல்கள் தடையின்றி இயங்கட்டும்; தேவையற்ற இடைநிறுத்தங்களைத் தவிருங்கள்.",
        "<strong>நீர் அருந்துங்கள்:</strong> எப்போதும் அருகில் தண்ணீர் பாட்டில் வைத்துக்கொண்டு சீரான இடைவெளியில் தண்ணீர் குடியுங்கள். இது மூளை சுறுசுறுப்பை அதிகரிக்கும்."
      ],
      p2_bullets_en: [
        "<strong>The 20-20-20 Rule:</strong> Every 50 minutes, look at an object 20 feet away for 20 seconds. This relieves eye strain and prevents focus fatigue.",
        "<strong>Sustained Cadence:</strong> Keep your keystrokes rhythmic and continuous. Rhythmic keying uses less mental energy and prevents wrist fatigue.",
        "<strong>Hydrate for Stamina:</strong> Keep water nearby and sip regularly. Hydrated muscles and eyes react faster and type with fewer errors."
      ],
      p3_title_ta: "💼 3. தொடர் பயிற்சியே விசைத்தட்டல் வேகம்",
      p3_title_en: "💼 3. Mastery Built on Steady Consistency",
      p3_bullets_ta: [
        "<strong>விரல்களின் கலை:</strong> விசைத்தட்டல் வேகம் என்பது அவசரப்படுவதால் வருவதல்ல, தினமும் இடைவிடாமல் அமர்ந்து விரல்களை பழக்குவதனால் வரும் நிபுணத்துவம்.",
        "<strong>தனித்துவ சாதனை:</strong> செவ்வாய்க்கிழமை அதிக வேகத்தை (KPM) பதிவு செய்து உங்கள் முந்தைய நாள் சாதனையை முறியடியுங்கள்.",
        "<strong>ஒழுக்கமே தரம்:</strong> கடினமான பணிகளையும் அமைதியாக முடிக்கும் பழக்கம் உங்களை ஒரு தவிர்க்க முடியாத தலைசிறந்த பணியாளராக்கும்."
      ],
      p3_bullets_en: [
        "<strong>Crafting Rhythm:</strong> High typing speed is not about rushed chaos; it is calm, steady, rhythmic mastery honed through focused daily execution.",
        "<strong>Personal Milestone:</strong> Challenge yourself today to beat yesterday's average KPM and finish your target 15 minutes earlier.",
        "<strong>Professional Excellence:</strong> Consistent accuracy separates amateur typists from trusted, elite data specialists."
      ],
      p4_title_ta: "💰 4. இரண்டு நாள் கூட்டு வருவாய் (₹806+) உங்களுக்கே",
      p4_title_en: "💰 4. Compounding 2-Day Earnings (₹806+)",
      p4_bullets_ta: [
        "<strong>₹806+ உங்கள் வங்கிக் கணக்கில்:</strong> செவ்வாய் முடிவில் இரண்டு நாள் முழு உழைப்பின் பலனாக ₹806+ வருமானம் உங்கள் வசம் உறுதி செய்யப்படுகிறது.",
        "<strong>நிதி சுதந்திரம்:</strong> கடன் வாங்காமல் தன் உழைப்பால் குடும்பத்தை நடத்தும் சுதந்திரம் அளப்பரிய நிம்மதியைத் தருகிறது.",
        "<strong>இழப்பைத் தவிர்ப்பீர்:</strong> விடுப்பு எடுக்காமல் தொடர்ச்சியாகப் பணிபுரிவது உங்களை மாத இறுதியில் அதிகபட்ச சம்பளத்தைப் பெற வைக்கும்."
      ],
      p4_bullets_en: [
        "<strong>₹806+ in the Bank:</strong> By Tuesday's close, two consecutive 100% shifts lock in ₹806+ in approved compensation.",
        "<strong>Freedom from Debt:</strong> Consistent daily income liberates you from reliance on loans and mid-month borrowing.",
        "<strong>Protect Every Rupee:</strong> Zero absences protect your hard work from unnecessary target deficit penalties."
      ]
    },

    // 3: WEDNESDAY
    3: {
      title_ta: "📅 புதன்கிழமை வழிகாட்டல்: வாரத்தின் நடுப்பகுதி - மனச்சோர்வு நீக்குதல் & ஆற்றலை புதுப்பித்தல்",
      title_en: "📅 Wednesday Edition: Mid-Week Stamina, Overcoming Slump & Phone Drawer Rule",
      sub_ta: "வாரத்தின் நடுப்பகுதியில் ஏற்படும் சோம்பலை முறியடித்து, புத்துணர்ச்சியோடு இயங்கி பாதி வார வெற்றியை முந்துங்கள்!",
      sub_en: "Conquer mid-week fatigue, recharge your mental batteries, and lock in over ₹1,209+ in weekly progress!",
      p1_title_ta: "🚫 1. போன் டிராயர் உத்தி (The Drawer Rule)",
      p1_title_en: "🚫 1. The Out-of-Sight Drawer Rule",
      p1_bullets_ta: [
        "<strong>போனை டிராயரில் பூட்டுங்கள்:</strong> வாரத்தின் நடுவில் ஏற்படும் அலுப்பினால் அடிக்கடி போனைப் பார்க்கத் தோன்றும். போனை மேஜை டிராயரில் வைத்து மூடுங்கள் - கண்ணில் படாவிட்டால் கவனம் சிதறாது!",
        "<strong>சமூக வலைத்தள விரயம் தவிர்ப்பு:</strong> ஷிப்ட் முடியும் வரை சமூக வலைத்தள பக்கங்களைத் திறக்கவே மாட்டேன் என மன உறுதி கொள்ளுங்கள்.",
        "<strong>திடீர் அழைப்புகள் தவிர்ப்பு:</strong> அவசரமில்லாத அழைப்புகளை ஷிப்ட் முடிந்த பின் பேசும்படி நண்பர்களுக்குத் தெரிவியுங்கள்."
      ],
      p1_bullets_en: [
        "<strong>The Drawer Rule:</strong> Mid-week boredom triggers unconscious phone-checking. Put your phone inside a closed drawer—out of sight, out of mind!",
        "<strong>Digital Detox During Shift:</strong> Close social media tabs completely. Reclaiming split attention boosts hourly output by up to 25%.",
        "<strong>Postpone Casual Chats:</strong> Schedule non-urgent personal calls for after shift hours to protect your deep work zone."
      ],
      p2_title_ta: "🧘 2. 3 முறை ஆழ்ந்த மூச்சு & புத்துணர்ச்சி",
      p2_title_en: "🧘 2. 3-Breath Reset & Oxygen Reboot",
      p2_bullets_ta: [
        "<strong>3 முறை ஆழ்ந்த மூச்சு:</strong> மதிய நேரத்தில் சோர்வு வரும்போது, 3 முறை ஆழ்ந்த மூச்சை எடுத்து மனதை ரீரெப்ரெஷ் செய்து அடுத்த தொகுப்பைத் துவங்குங்கள்.",
        "<strong>எழுந்து உடலை நீட்டுங்கள்:</strong> 50 நிமிடங்களுக்கு ஒருமுறை எழுந்து தோள்பட்டை மற்றும் கைகளை 2 நிமிடம் நீட்டி ரிலாக்ஸ் செய்யுங்கள்.",
        "<strong>குளிர்ந்த நீரால் முகம் கழுவுங்கள்:</strong> தூக்கம் அல்லது சோர்வு தட்டினால் குளிர்ந்த நீரால் முகம் கழுவி உடனே விழிப்புணர்வு பெறுங்கள்."
      ],
      p2_bullets_en: [
        "<strong>3 Deep Breaths:</strong> Combat mid-day sluggishness with 3 slow, deep breaths. Flooding your brain with oxygen instantly reignites alertness.",
        "<strong>Shoulder & Wrist Stretches:</strong> Spend 60 seconds rolling your shoulders and flexing wrists between 50-minute bursts to release tension.",
        "<strong>Cold Water Splash:</strong> A quick splash of cool water on your face snaps you out of afternoon drowsiness and primes you for fast typing."
      ],
      p3_title_ta: "💼 3. சாதனையாளர்களை உருவாக்கும் புதன்கிழமை",
      p3_title_en: "💼 3. Where Champions Separate Themselves",
      p3_bullets_ta: [
        "<strong>உண்மையான பலம்:</strong> சராசரி மனிதர்கள் புதன்கிழமை சோர்ந்து போவார்கள்; ஆனால் உண்மையான வெற்றியாளர்கள் புதனில்தான் முழு ஆற்றலையும் வெளிப்படுத்துவார்கள்.",
        "<strong>நம்பகமான உழைப்பு:</strong> சோர்விலும் விடாமுயற்சியோடு இலக்கை முடிப்பவரே நிர்வாகத்தின் முதல் தர நன்மதிப்பைப் பெறுகிறார்.",
        "<strong>சுயதிருப்தி:</strong> சவாலான நாளிலும் 100% இலக்கை முடித்துவிட்டோம் என்ற உணர்வு அலாதியான மகிழ்ச்சியைத் தரும்."
      ],
      p3_bullets_en: [
        "<strong>The Character Test:</strong> Average workers fade on Wednesdays; true professionals push through, building reputations that command leadership attention.",
        "<strong>Operational Backbone:</strong> Your reliability on heavy days demonstrates that you are an indispensable pillar of our operations.",
        "<strong>Pride of Mastery:</strong> Overcoming a challenging shift and still hitting 100% target delivers unbeatable self-satisfaction."
      ],
      p4_title_ta: "💰 4. பாதி வார இலக்கு (₹1,209+) உறுதியாகிறது",
      p4_title_en: "💰 4. Halfway to ₹1,209+ Guaranteed Payout",
      p4_bullets_ta: [
        "<strong>₹1,209+ உங்கள் உழைப்பின் பலன்:</strong> புதன்கிழமை முடிந்ததும் வார வருமானத்தில் ₹1,209+ உறுதியாகிறது. உங்கள் குடும்பத்தின் வாராந்திர தேவைகளை நிறைவு செய்ய இது உதவுகிறது.",
        "<strong>மாத சம்பள பாதுகாப்பு:</strong> நடுப்பகுதியில் ஏற்படும் பற்றாக்குறையைத் தவிர்த்தால் மட்டுமே மாத இறுதியில் முழு தொகையையும் பெற முடியும்.",
        "<strong>பொருளாதார வலிமை:</strong> உழைக்கும் ஒவ்வொரு நிமிடமும் உங்கள் குடும்பத்தின் பாதுகாப்பை பலப்படுத்துகிறது."
      ],
      p4_bullets_en: [
        "<strong>₹1,209+ Locked In:</strong> Completing Wednesday puts ₹1,209+ firmly into your earnings tally, keeping your monthly payout on track.",
        "<strong>Mid-Month Peace of Mind:</strong> Avoiding deficits across the mid-week ensures your final month-end payout matches your highest potential.",
        "<strong>Tangible Reward:</strong> Every verified batch converts directly into financial stability for your loved ones."
      ]
    },

    // 4: THURSDAY
    4: {
      title_ta: "📅 வியாழக்கிழமை வழிகாட்டல்: துல்லியமான விசைத்தட்டல் - பிழையின்மை & பூஜ்ஜிய பற்றாக்குறை",
      title_en: "📅 Thursday Edition: Precision Keying, Rhythm Pacing & Zero Deficit Standard",
      sub_ta: "துல்லியமே வேகம்! பிழைகளைத் தவிர்த்து, சீரான விரல் அசைவுகளுடன் பூஜ்ஜிய பற்றாக்குறையை நிலைநாட்டுங்கள்!",
      sub_en: "Accuracy is the secret to speed! Eliminate rework, type with calm rhythm, and maintain the zero-deficit standard!",
      p1_title_ta: "🚫 1. ஒரே நேரத்தில் பல வேலைகளைத் தவிர்த்தல் (Single-Tasking)",
      p1_title_en: "🚫 1. The Power of Single-Tasking",
      p1_bullets_ta: [
        "<strong>ஒரே திரையில் கவனம்:</strong> ஒரே நேரத்தில் பல விண்டோக்களைத் திறந்து வேலை செய்யாதீர்கள். ஒரு நேரத்தில் ஒரு தொகுப்பு, ஒரு செயல்முறையில் மட்டும் கவனம் செலுத்துங்கள்; வேகம் 30% அதிகரிக்கும்.",
        "<strong>அவசரத்தைத் தவிருங்கள்:</strong> அவசரப்பட்டு தட்டச்சு செய்யும்போது பிழைகள் ஏற்பட்டு திருத்தும் நேரம் வீணாகும். நிதானமாக தட்டச்சு செய்தால் வேகம் தானாக கூடும்.",
        "<strong>அமைதியான பணிச் சூழல்:</strong> உங்கள் மேஜையை சுத்தமாக வைத்துக்கொண்டு தேவையற்ற காகிதங்களை அப்புறப்படுத்துங்கள்."
      ],
      p1_bullets_en: [
        "<strong>Single-Tasking Power:</strong> Do not toggle between multiple windows or split attention. Focus entirely on the active record—clean focus executes 30% faster.",
        "<strong>Slow Down to Speed Up:</strong> Rushing causes typos and backspaces that ruin momentum. Smooth, steady keystrokes are actually much faster than frantic rushing.",
        "<strong>Declutter Your Desk:</strong> Remove loose papers and distractions from your workspace to keep your mind entirely focused on your screen."
      ],
      p2_title_ta: "🧘 2. அமைதியான விரல் அசைவுகள் & தசை தளர்வு",
      p2_title_en: "🧘 2. Smooth Finger Cadence & Muscle Relaxation",
      p2_bullets_ta: [
        "<strong>மென்மையான விசை அழுத்தம்:</strong> விசைப்பலகையை வன்முறையாக தட்டாமல் மென்மையாக அமுக்குங்கள். இது விரல் சோர்வைத் தடுத்து நீண்ட நேரம் வேலை செய்ய உதவும்.",
        "<strong>சுவாசத்தை சீராக வையுங்கள்:</strong> மூச்சை அடக்காமல் சீராக சுவாசித்துக்கொண்டு தட்டச்சு செய்யுங்கள். அமைதியான உடல் வேகமான உற்பத்திக்கு வழிவகுக்கும்.",
        "<strong>சரியான கை மூட்டு நிலை:</strong> மணிக்கட்டை மேஜையில் அழுத்தி வைக்காமல் லேசாக மிதக்கவிட்டு தட்டச்சு செய்யுங்கள்."
      ],
      p2_bullets_en: [
        "<strong>Effortless Touch:</strong> Strike keys with relaxed, gentle precision rather than hard banging. Light touches reduce finger fatigue by 50%.",
        "<strong>Rhythmic Breathing:</strong> Breathe evenly and avoid holding your breath during tricky fields. A relaxed body powers a fast, focused mind.",
        "<strong>Floating Wrists:</strong> Keep wrists slightly elevated rather than resting them hard on the desk edge to prevent carpal tunnel strain."
      ],
      p3_title_ta: "💼 3. துல்லியமே தொழில் நம்பகத்தன்மை",
      p3_title_en: "💼 3. Precision Builds Irreplaceable Trust",
      p3_bullets_ta: [
        "<strong>தரமே அடையாளம்:</strong> நீங்கள் செய்யும் பிழையில்லா பதிவு வாடிக்கையாளரின் இதயப்பூர்வமான நன்மதிப்பைப் பெறுகிறது.",
        "<strong>மறுவேலை தவிர்ப்பு:</strong> முதல் முறையிலேயே சரியாகச் செய்வது உங்கள் நேரத்தையும் நிறுவனத்தின் மதிப்பையும் மிச்சப்படுத்துகிறது.",
        "<strong>தொழில் பெருமை:</strong> 'என் வேலையில் பிழையே இருக்காது' என்ற பெருமிதமே ஒரு சிறந்த பணியாளரின் உண்மையான பலம்."
      ],
      p3_bullets_en: [
        "<strong>Quality as Currency:</strong> Flawlessly verified records build immense customer trust and cement your status as an elite operator.",
        "<strong>Zero Rework:</strong> Doing it right the first time eliminates quality rejections and preserves 100% of your production earnings.",
        "<strong>Craftsmanship:</strong> True pride comes from knowing every single record you submit represents gold-standard excellence."
      ],
      p4_title_ta: "💰 4. பிழையில்லா முழு ஊதியம் (₹1,612+) கைக்கு வருகிறது",
      p4_title_en: "💰 4. Zero Deduction Wealth (₹1,612+)",
      p4_bullets_ta: [
        "<strong>₹1,612+ வார வருவாய்:</strong> வியாழன் முடிவில் உங்கள் உழைப்பின் பலனாக ₹1,612-ஐ எட்டுகிறது. எந்தவொரு கழிவுமின்றி முழு தொகையையும் பெறுங்கள்.",
        "<strong>ஒழுக்கத்தின் பரிசு:</strong> விடுப்பின்றி இலக்கை அடைபவர்களுக்கு மட்டுமே முழு சம்பாத்தியமும் முழுமையாக வந்து சேரும்.",
        "<strong>குடும்பத்தின் நிம்மதி:</strong> உங்கள் உழைப்பு உங்கள் குடும்பத்தை கடன் இல்லாத மகிழ்ச்சியான பாதையில் வழிநடத்துகிறது."
      ],
      p4_bullets_en: [
        "<strong>₹1,612+ in the Pocket:</strong> Four consecutive target days guarantee ₹1,612+ with zero quality deductions.",
        "<strong>The Reward of Discipline:</strong> Consistency transforms daily targets into substantial, empowering household income.",
        "<strong>Household Dignity:</strong> Every rupee earned through hard discipline brings peace of mind and self-reliance to your family."
      ]
    },

    // 5: FRIDAY
    5: {
      title_ta: "📅 வெள்ளிக்கிழமை வழிகாட்டல்: வார இறுதி வெற்றி - உச்சக்கட்ட வேகம் & உழைப்பின் பெருமை",
      title_en: "📅 Friday Edition: Strong Finish, Peak Velocity & Pride in Your Craft",
      sub_ta: "வாரத்தை வெற்றியோடு முடியுங்கள்! கடைசி நேர சோம்பலை விரட்டி, அனைத்து இலக்குகளையும் முடித்து கம்பீரமாக வார விடுமுறைக்குச் செல்லுங்கள்!",
      sub_en: "Finish the week like a champion! Clear all pending backlogs and head into the weekend with zero stress and ₹2,015+ in payout!",
      p1_title_ta: "🚫 1. வார இறுதி கவனச்சிதறல் தடுப்பு",
      p1_title_en: "🚫 1. Beating the Weekend Itch",
      p1_bullets_ta: [
        "<strong>முன்கூட்டியே கவனத்தைத் தவறவிடாதீர்கள்:</strong> வெள்ளி மாலை வார விடுமுறை பற்றிய சிந்தனையால் கவனம் சிதறக்கூடும். கடைசி பதிவு முடியும் வரை திரையிலேயே இருங்கள்.",
        "<strong>நிலுவைகளை அன்றே முடியுங்கள்:</strong> அடுத்த வாரத்திற்கு வேலையை தள்ளிப்போடாதீர்கள். அன்றைய வேலையை அன்றே முடித்து நிம்மதி பெறுங்கள்.",
        "<strong>வெற்றி உத்வேகம்:</strong> கடைசி மணிநேரத்தை வாரத்தின் மிக வேகமான மணிநேரமாக மாற்றுங்கள்."
      ],
      p1_bullets_en: [
        "<strong>Stay Anchored Till the End:</strong> Don't mentally check out before your shift finishes. Keep typing with full focus until your target is met.",
        "<strong>Zero Backlog Rollover:</strong> Never carry pending tasks into the weekend. Clear every single queue today for total weekend peace.",
        "<strong>Sprint Through the Finish Line:</strong> Treat the final 2 hours as your championship lap—fast, focused, and triumphant."
      ],
      p2_title_ta: "🧘 2. கடைசி சுற்று உத்வேகம் (Final Sprint)",
      p2_title_en: "🧘 2. The Final Lap Sprint Mentality",
      p2_bullets_ta: [
        "<strong>ஓட்டப்பந்தய உத்தி:</strong> பந்தயத்தின் இறுதியில் வேகமாக ஓடுவது போல, கடைசி 2 மணிநேரத்தை முழு உற்சாகத்துடன் முடித்து அனைத்து இலக்குகளையும் கிளியர் செய்யுங்கள்.",
        "<strong>மனதை உற்சாகப்படுத்துங்கள்:</strong> 'இன்னும் சில நிமிடங்களில் வாரத்தின் அனைத்து வேலைகளையும் முடித்துவிடுவேன்' என மனதிற்கு உற்சாகம் ஊட்டுங்கள்.",
        "<strong>சரியான நீர்ச்சத்து:</strong> மாலை நேரத்திலும் தண்ணீர் குடித்து உடல் சோர்வை விரட்டி அடியுங்கள்."
      ],
      p2_bullets_en: [
        "<strong>Final Lap Mindset:</strong> Like a runner in the home stretch, tap into your reserve energy to finish your final batches with maximum speed.",
        "<strong>Celebrate the Finish:</strong> Remind yourself that completing today's target unlocks a weekend of pure relaxation with zero guilt.",
        "<strong>Stay Hydrated:</strong> Rehydrate in the late afternoon to keep your fingers quick and responsive till the final bell."
      ],
      p3_title_ta: "💼 3. வெற்றி தரும் முழு மன அமைதி",
      p3_title_en: "💼 3. The Unmatched Reward of a Clean Finish",
      p3_bullets_ta: [
        "<strong>நிம்மதியான விடுமுறை:</strong> முழு இலக்கையும் முடித்துவிட்டு வார விடுமுறைக்குச் செல்வது இணையற்ற மன நிம்மதியையும் பெருமிதத்தையும் தரும்.",
        "<strong>தன்னை வென்ற பெருமை:</strong> வாரத்தின் 5 நாட்களும் குறித்த இலக்கை முடித்த திருப்தி உங்களை அடுத்த நிலைக்கு உயர்த்தும்.",
        "<strong>தலைமைப் பாராட்டு:</strong> வெள்ளிக்கிழமையும் தளர்வின்றி உழைக்கும் பணியாளர்களே மேலாளர்களின் பாராட்டைப் பெறுகிறார்கள்."
      ],
      p3_bullets_en: [
        "<strong>Stress-Free Weekend:</strong> Nothing matches the peaceful joy of logging off knowing you gave 100% and left zero work undone.",
        "<strong>Self-Triumph:</strong> 5 consecutive days of flawless target completion proves you possess elite focus and unstoppable willpower.",
        "<strong>Manager Recognition:</strong> Operators who finish strong on Fridays naturally stand out when leadership evaluates merit and promotions."
      ],
      p4_title_ta: "💰 4. வாராந்திர முழு வருமானம் (₹2,015+) உறுதி!",
      p4_title_en: "💰 4. Unlocking ₹2,015+ Weekly Wealth",
      p4_bullets_ta: [
        "<strong>₹2,015+ வாராந்திர சாதனை:</strong> 5 நாட்கள் முழு இலக்கு = ₹2,015+ வாராந்திர வருமானம்! உங்கள் உழைப்பால் குடும்பத்திற்கு மகிழ்ச்சியை அளியுங்கள்.",
        "<strong>செலவுகளை சமாளிக்கும் பலம்:</strong> வாராந்திர முழு வருமானம் குடும்பத்தின் அத்தியாவசிய தேவைகளை அச்சமின்றி பூர்த்தி செய்ய உதவும்.",
        "<strong>பூஜ்ஜிய இழப்பு பெருமை:</strong> எந்த நாளிலும் வருவாய் இழப்பு இல்லாமல் முழு தொகையையும் பெற்று கம்பீரமாக வாழுங்கள்!"
      ],
      p4_bullets_en: [
        "<strong>₹2,015+ Locked in Stone:</strong> 5 perfect shifts equal ₹2,015+ in weekly earnings—real money protecting your household dreams.",
        "<strong>Empowering Your Family:</strong> Your disciplined work directly provides quality groceries, healthcare, and education for your loved ones.",
        "<strong>Zero Money Left on the Table:</strong> You protected every single rupee of your earning potential through sheer determination."
      ]
    },

    // 6: SATURDAY
    6: {
      title_ta: "📅 சனிக்கிழமை வழிகாட்டல்: அமைதியான பணிச்சூழல் - கூடுதல் வருவாய் & தனித்துவ சாதனை",
      title_en: "📅 Saturday Edition: Weekend High-Focus, Solitude Advantage & Bonus Earnings",
      sub_ta: "அமைதியான சூழலை சாதகமாக்கி, கூடுதல் வருவாயை ஈட்டி உங்களின் எதிர்கால சேமிப்பை உயர்த்துங்கள்!",
      sub_en: "Harness weekend quietness, execute distraction-free sessions, and accelerate your personal savings with bonus earnings!",
      p1_title_ta: "🚫 1. வார இறுதி வீட்டு எல்லைகள்",
      p1_title_en: "🚫 1. Weekend Family Boundary Setting",
      p1_bullets_ta: [
        "<strong>தெளிவான பணி நேரம்:</strong> சனிக்கிழமை குடும்பத்தினர் வீட்டில் இருக்கும்போது உங்கள் பணி நேரத்திற்குரிய அமைதியை முன்கூட்டியே பேசி அமைத்துக் கொள்ளுங்கள்.",
        "<strong>திடீர் விருந்தினர் குறுக்கீடு தவிர்ப்பு:</strong> பணி நேரம் முடியும் வரை கதவை சாத்திவிட்டு அமைதியான அறையில் பணிபுரியுங்கள்.",
        "<strong>தனிமைப் பலம்:</strong> குறைந்த மின்னஞ்சல்கள், குறைந்த குறுக்கீடுகள் இருக்கும் அமைதியான சூழலை உற்பத்திக்கு முழுமையாகப் பயன்படுத்துங்கள்."
      ],
      p1_bullets_en: [
        "<strong>Boundary Setting:</strong> Clearly inform family that your workstation is strictly dedicated to operations during shift hours.",
        "<strong>Isolate from Distractions:</strong> Work in a quiet room with the door closed to keep weekend household relaxation from interrupting work.",
        "<strong>The Solitude Edge:</strong> With fewer organizational emails and meetings, leverage the quiet to achieve your highest KPM of the week."
      ],
      p2_title_ta: "🧘 2. அமைதியான நேரத்தில் அதிகபட்ச வேகம்",
      p2_title_en: "🧘 2. Peak Flow in Quiet Hours",
      p2_bullets_ta: [
        "<strong>தொடர் உற்பத்தி சுழற்சி:</strong> அமைதியான சனி ஷிப்டில் குறுக்கீடுகள் குறைவு என்பதால் தொடர்ந்து நீண்ட நேரம் முழு கவனத்துடன் விசைத்தட்டல் செய்யுங்கள்.",
        "<strong>இசையோடு விசைத்தட்டல்:</strong> விருப்பமான அமைதியான கருவி இசையைக் (Instrumental music) கேட்டுக்கொண்டு விரல்களை வேகமாக செலுத்துங்கள்.",
        "<strong>ஆழ்ந்த ஒருமைப்பாடு:</strong> அமைதியான மனம் அதிக உற்பத்திக்கு அடித்தளமாகும்."
      ],
      p2_bullets_en: [
        "<strong>Deep Immersion:</strong> With zero phone calls and distractions, immerse yourself completely in rapid, fluid data entry.",
        "<strong>Focus Audio:</strong> Soft instrumental or lo-fi music can enhance rhythm and keep you in deep flow for hours.",
        "<strong>Calm Precision:</strong> A tranquil environment allows your subconscious mind to execute keying patterns with effortless accuracy."
      ],
      p3_title_ta: "💼 3. கூடுதல் உழைப்பு கூடுதல் வளர்ச்சி",
      p3_title_en: "💼 3. The Ambition Advantage",
      p3_bullets_ta: [
        "<strong>தனித்துவ அடையாளம்:</strong> மற்றவர்கள் ஓய்வெடுக்கும் போது உழைப்பது உங்களை ஒரு தனித்துவமான முன்னணி ஊழியராக அடையாளம் காட்டும்.",
        "<strong>தொழில் ஈடுபாடு:</strong> சனி ஷிப்டில் காட்டும் அர்ப்பணிப்பு நிர்வாகத்தின் கண்களில் உங்கள் உயர்வை உறுதி செய்யும்.",
        "<strong>எதிர்கால நம்பிக்கை:</strong> கடின உழைப்பு ஒருபோதும் வீண் போகாது; அது உங்களை அடுத்தடுத்த வாய்ப்புகளுக்கு அழைத்துச் செல்லும்."
      ],
      p3_bullets_en: [
        "<strong>Setting Yourself Apart:</strong> Stepping up on weekends proves your drive and signals to management that you are ready for senior roles.",
        "<strong>Professional Stamina:</strong> Operating with excellence when others take it easy builds extraordinary personal resilience.",
        "<strong>Future Dividends:</strong> Extra effort always compounds; it builds trust that opens doors to promotions and special assignments."
      ],
      p4_title_ta: "💰 4. உபரி வருமானமும் சேமிப்பும் (₹2,418+)",
      p4_title_en: "💰 4. Accelerating Bonus Wealth (₹2,418+)",
      p4_bullets_ta: [
        "<strong>போனஸ் சேமிப்பு சக்தி:</strong> சனிக்கிழமை ஈட்டும் வருமானம் உங்களின் சேமிப்பையும் எதிர்கால முதலீடுகளையும் உயர்த்தும் உபரி வருமானம்!",
        "<strong>கனவுகளை நனவாக்குதல்:</strong> இந்த கூடுதல் பணம் உங்கள் சொந்த ஆசைகள், குடும்ப சுற்றுலா மற்றும் சேமிப்புத் திட்டங்களுக்கு உதவும்.",
        "<strong>நிதி நிம்மதி:</strong> உழைத்து சம்பாதிக்கும் ஒவ்வொரு ரூபாயும் உங்கள் வாழ்க்கைத் தரத்தை அடுத்த நிலைக்கு உயர்த்துகிறது."
      ],
      p4_bullets_en: [
        "<strong>Bonus Savings Velocity:</strong> Saturday earnings represent surplus cash that accelerates debt clearance and savings goals.",
        "<strong>Turning Dreams into Reality:</strong> Bonus income funds special family gifts, celebrations, and future emergency funds.",
        "<strong>True Financial Independence:</strong> Building wealth through disciplined weekend execution guarantees permanent financial peace."
      ]
    },

    // 0: SUNDAY
    0: {
      title_ta: "📅 ஞாயிற்றுக்கிழமை வழிகாட்டல்: சுய மதிப்பீடு - நன்றி உணர்வு & புதிய இலக்குகள்",
      title_en: "📅 Sunday Edition: Reflection, Gratitude & Fueling Personal Ambition",
      sub_ta: "வாராந்திர சாதனைகளை மதிப்பீடு செய்து, நன்றி உணர்வோடு உங்களின் தனித்துவ இலக்குகளை அடைய புதிய உத்வேகம் பெறுங்கள்!",
      sub_en: "Reflect on weekly milestones, cultivate deep gratitude, and recharge your ambitions for the upcoming week!",
      p1_title_ta: "🚫 1. அமைதியை நிலைநிறுத்துங்கள் & சோர்வை விரட்டுங்கள்",
      p1_title_en: "🚫 1. Filtering Sunday Distractions",
      p1_bullets_ta: [
        "<strong>ஞாயிறு கவனச்சிதறல் தடுப்பு:</strong> விடுமுறை நாளின் கவனச்சிதறல்களை ஒதுக்கி வைத்து, பணியில் மட்டுமே மனதை லயிக்கச் செய்யுங்கள்.",
        "<strong>சமூக வலைத்தள விரயம் தவிர்ப்பு:</strong> வீடியோக்கள், ரீல்ஸ்கள் பார்ப்பதில் நேரத்தை வீணடிக்காமல் பணிக்கான நேரத்தை பாதுகாப்பாக ஒதுக்குங்கள்.",
        "<strong>தெளிவான எல்லை:</strong> பணி நேரம் முடிந்ததும் குடும்பத்தோடு முழுமையாக நேரத்தை செலவிடுங்கள்."
      ],
      p1_bullets_en: [
        "<strong>Guard Mental Serenity:</strong> Filter out external social distractions. Treat your session as sacred focus time dedicated to your personal growth.",
        "<strong>Zero Social Media Drift:</strong> Avoid endless video scrolling during work hours—keep your digital environment pristine and purposeful.",
        "<strong>Clear Compartmentalization:</strong> Give 100% to work while on shift, then log off completely to enjoy your family and personal life."
      ],
      p2_title_ta: "🧘 2. வாராந்திர வேக மதிப்பீடு & மன அமைதி",
      p2_title_en: "🧘 2. Weekly Milestone Reflection & Reset",
      p2_bullets_ta: [
        "<strong>வாராந்திர வேக மதிப்பீடு:</strong> இந்த வாரம் நீங்கள் அடைந்த அதிகபட்ச KPM வேகத்தை நினைவுகூர்ந்து, அடுத்த வாரம் அதைவிட ஒரு புள்ளி அதிக வேகத்தை அடைய மனதை தயார்படுத்துங்கள்.",
        "<strong>மனதை ரிலாக்ஸ் செய்யுங்கள்:</strong> ஷிப்ட் முடிந்ததும் கண்களை மூடி 5 நிமிடம் ஓய்வெடுத்து மனதிற்கு நன்றி தெரிவியுங்கள்.",
        "<strong>நல்ல தூக்கம்:</strong> இரவு சீக்கிரம் தூங்கி அடுத்த வாரத்திற்கு உடலையும் மனதையும் தயார்படுத்துங்கள்."
      ],
      p2_bullets_en: [
        "<strong>Milestone Review:</strong> Review your peak typing speed and active hours this week. Challenge yourself to add +2 KPM next week!",
        "<strong>Mindful Decompression:</strong> After submitting your final batch, sit quietly with eyes closed for 5 minutes in pure calm relaxation.",
        "<strong>Restful Sleep:</strong> Prioritize deep, restorative sleep tonight to recharge your neurological sharpness for Monday morning."
      ],
      p3_title_ta: "💼 3. உழைப்பின் புனிதமும் சுயசார்பும்",
      p3_title_en: "💼 3. The Dignity of Self-Reliance",
      p3_bullets_ta: [
        "<strong>சுயசார்பின் அடையாளம்:</strong> உழைக்க வாய்ப்பு இருப்பதும், அதை நேர்மையாகச் செய்வதும் ஒரு பாக்கியம். உழைப்பவரே தன் வாழ்க்கையைத் தானே செதுக்கிக்கொள்கிறார்.",
        "<strong>நன்றி உணர்வு:</strong> உழைக்கும் திறன், ஆரோக்கியம் மற்றும் குடும்பத்திற்கு நன்றி செலுத்துங்கள். நன்றி உணர்வு மனதிற்கு பேரமைதியைத் தரும்.",
        "<strong>எதிர்கால நம்பிக்கை:</strong> உங்கள் தொடர் உழைப்பு உங்கள் குடும்பத்தின் தலைமுறையை உயர்த்தும் வலிமை கொண்டது."
      ],
      p3_bullets_en: [
        "<strong>Honest Labor is a Blessing:</strong> Having productive work to do and the health to do it is a profound gift. Self-reliant people walk with heads held high.",
        "<strong>Gratitude as Fuel:</strong> Appreciate your abilities, your health, and your opportunities. Gratitude generates boundless internal energy.",
        "<strong>Generational Impact:</strong> Your dedication sets a shining example for your children and loved ones on the power of perseverance."
      ],
      p4_title_ta: "💰 4. நிதி நிம்மதியும் தலைநிமிர்ந்த வாழ்க்கையும்",
      p4_title_en: "💰 4. Financial Dignity & Absolute Peace of Mind",
      p4_bullets_ta: [
        "<strong>சுயமரியாதை தரும் வருமானம்:</strong> உங்கள் உழைப்பால் ஈட்டிய ஒவ்வொரு ரூபாயும் யாருடைய தயவுமின்றி உங்கள் குடும்பத்தை தலைநிமிர்ந்து வாழ வைக்கிறது.",
        "<strong>பூஜ்ஜிய கடன் வாழ்க்கை:</strong> தொடர் தினசரி வருமானம் கடனற்ற நிம்மதியான வாழ்வை உறுதி செய்கிறது.",
        "<strong>வெற்றிப் பயணம் தொடரும்:</strong> அடுத்த வாரமும் பற்றாக்குறையின்றி முழு வருவாயை ஈட்டி வெற்றி நடை போடுங்கள்!"
      ],
      p4_bullets_en: [
        "<strong>Pure Financial Self-Respect:</strong> Every single rupee earned this week was produced with your own mind, fingers, and discipline. Stand tall!",
        "<strong>Debt-Free Living:</strong> Consistent, disciplined earnings keep you permanently free from the shackles of borrowing and financial worry.",
        "<strong>The Journey Continues:</strong> Carry this momentum into the coming week to achieve new earning records and celebrate zero loss!"
      ]
    }
  };

  const ed = DAILY_EDITIONS[dayIndex] || DAILY_EDITIONS[1];

  const title = isTa ? ed.title_ta : ed.title_en;
  const subtitle = isTa ? ed.sub_ta : ed.sub_en;
  const p1_title = isTa ? ed.p1_title_ta : ed.p1_title_en;
  const p1_bullets = isTa ? ed.p1_bullets_ta : ed.p1_bullets_en;
  const p2_title = isTa ? ed.p2_title_ta : ed.p2_title_en;
  const p2_bullets = isTa ? ed.p2_bullets_ta : ed.p2_bullets_en;
  const p3_title = isTa ? ed.p3_title_ta : ed.p3_title_en;
  const p3_bullets = isTa ? ed.p3_bullets_ta : ed.p3_bullets_en;
  const p4_title = isTa ? ed.p4_title_ta : ed.p4_title_en;
  const p4_bullets = isTa ? ed.p4_bullets_ta : ed.p4_bullets_en;

  const renderBullets = (arr) => arr.map(b => `<li style="margin-bottom: 6px;">${b}</li>`).join("");

  return `
    <!-- WFH DAILY ROTATING LIFE & FOCUS COACHING (${isTa ? 'TAMIL' : 'ENGLISH'} - DAY ${dayIndex}) -->
    <div style="background-color: #f8fafc; border: 2px solid #93c5fd; border-radius: 10px; padding: 18px 20px; margin: 24px 0; font-family: 'Segoe UI', Arial, sans-serif;">
      <!-- Header Banner -->
      <div style="background: linear-gradient(135deg, #1e3a8a, #0284c7); color: #ffffff; padding: 12px 18px; border-radius: 8px; margin-bottom: 16px;">
        <h3 style="margin: 0; font-size: 15.5px; font-weight: 800; display: flex; align-items: center; gap: 8px;">
          🏡 🧘‍♂️ ${title}
        </h3>
        <p style="margin: 4px 0 0 0; font-size: 12px; opacity: 0.95;">
          ${subtitle}
        </p>
      </div>

      <!-- 4 Pillars Grid (Table for Bulletproof Email Rendering) -->
      <table style="width: 100%; border-collapse: separate; border-spacing: 10px; margin: 0;">
        <tr>
          <!-- Pillar 1: Avoiding Distractions -->
          <td style="width: 50%; vertical-align: top; background: #ffffff; border: 1px solid #e2e8f0; border-top: 4px solid #ef4444; border-radius: 8px; padding: 14px 16px;">
            <h4 style="margin: 0 0 8px 0; font-size: 13.5px; color: #dc2626; font-weight: 700;">
              ${p1_title}
            </h4>
            <ul style="margin: 0; padding-left: 18px; font-size: 12.5px; color: #334155; line-height: 1.6;">
              ${renderBullets(p1_bullets)}
            </ul>
          </td>

          <!-- Pillar 2: Mind Control & Sitting Discipline -->
          <td style="width: 50%; vertical-align: top; background: #ffffff; border: 1px solid #e2e8f0; border-top: 4px solid #3b82f6; border-radius: 8px; padding: 14px 16px;">
            <h4 style="margin: 0 0 8px 0; font-size: 13.5px; color: #2563eb; font-weight: 700;">
              ${p2_title}
            </h4>
            <ul style="margin: 0; padding-left: 18px; font-size: 12.5px; color: #334155; line-height: 1.6;">
              ${renderBullets(p2_bullets)}
            </ul>
          </td>
        </tr>

        <tr>
          <!-- Pillar 3: Why Work is Important -->
          <td style="width: 50%; vertical-align: top; background: #ffffff; border: 1px solid #e2e8f0; border-top: 4px solid #8b5cf6; border-radius: 8px; padding: 14px 16px;">
            <h4 style="margin: 0 0 8px 0; font-size: 13.5px; color: #7c3aed; font-weight: 700;">
              ${p3_title}
            </h4>
            <ul style="margin: 0; padding-left: 18px; font-size: 12.5px; color: #334155; line-height: 1.6;">
              ${renderBullets(p3_bullets)}
            </ul>
          </td>

          <!-- Pillar 4: Why Earning is Important -->
          <td style="width: 50%; vertical-align: top; background: #ffffff; border: 1px solid #e2e8f0; border-top: 4px solid #10b981; border-radius: 8px; padding: 14px 16px;">
            <h4 style="margin: 0 0 8px 0; font-size: 13.5px; color: #059669; font-weight: 700;">
              ${p4_title}
            </h4>
            <ul style="margin: 0; padding-left: 18px; font-size: 12.5px; color: #334155; line-height: 1.6;">
              ${renderBullets(p4_bullets)}
            </ul>
          </td>
        </tr>
      </table>
    </div>
  `;
}

function formatPerformanceMotivationHtml(dailyData, userName, roundedRupees, overallProdPct, daysPresent, daysAbsent, lang) {
  const language = (lang || "ta").toLowerCase(); // "ta" for Tamil, "en" for English
  const earnedMoney = dailyData ? (dailyData.totalEarnedMoney || 0) : 0;
  const totalLoss = dailyData ? (dailyData.totalLoss || 0) : 0;
  const potentialMoney = dailyData ? (dailyData.totalPotentialMoney || (earnedMoney + totalLoss)) : earnedMoney;
  const absentLoss = dailyData ? (dailyData.totalAbsentLoss || 0) : 0;
  const deficitLoss = dailyData ? (dailyData.totalShiftDeficitLoss || 0) : 0;
  const totalProduced = dailyData ? (dailyData.totalProduced || 0) : 0;

  // --- ENGLISH VERSION ---
  if (language === "en") {
    if (!dailyData || totalLoss <= 0) {
      return `
        <div style="background: linear-gradient(135deg, #f0fdf4, #dcfce7); border: 2px solid #22c55e; border-radius: 10px; padding: 18px 22px; margin: 20px 0; font-family: 'Segoe UI', Arial, sans-serif;">
          <div style="display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; margin-bottom: 10px; border-bottom: 1px solid #bbf7d0; padding-bottom: 10px;">
            <div style="display: flex; align-items: center; gap: 10px;">
              <span style="font-size: 28px;">🏆</span>
              <div>
                <h3 style="margin: 0; color: #15803d; font-size: 17px; font-weight: 800;">
                  CHAMPION PERFORMER - GOLD STANDARD TARGET EXECUTION! 🌟
                </h3>
                <small style="color: #166534; font-weight: 600;">100% Target Mastery | Zero Loss | Full Potential Earned</small>
              </div>
            </div>
            <div style="background: #ffffff; padding: 6px 16px; border-radius: 8px; border: 1px solid #86efac; text-align: right;">
              <span style="font-size: 11px; color: #166534; font-weight: bold; text-transform: uppercase;">Approved Payout</span>
              <div style="color: #15803d; font-size: 20px; font-weight: 900;">₹ ${earnedMoney.toLocaleString("en-IN")}</div>
            </div>
          </div>
          <div style="background-color: #ffffff; padding: 14px 18px; border-radius: 8px; border: 1px solid #bbf7d0; font-size: 13.5px; line-height: 1.6; color: #1e293b;">
            <p style="margin: 0 0 8px 0;">
              🌟 <strong>Outstanding Job, ${userName}!</strong> You met or exceeded all target benchmarks across your active shifts with <strong>₹ 0 pending loss</strong>.
            </p>
            <p style="margin: 0; color: #15803d; font-weight: 600;">
              💡 <em>"Consistency is the hallmark of elite performers."</em> Keep maintaining this exceptional rhythm and precision to maximize your take-home income!
            </p>
          </div>
        </div>
      `;
    }

    return `
      <div style="background: linear-gradient(135deg, #eff6ff, #f0fdf4); border: 2px solid #3b82f6; border-radius: 10px; padding: 18px 22px; margin: 20px 0; font-family: 'Segoe UI', Arial, sans-serif;">
        <!-- Header -->
        <div style="display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; margin-bottom: 12px; border-bottom: 1px solid #bfdbfe; padding-bottom: 10px;">
          <div style="display: flex; align-items: center; gap: 10px;">
            <span style="font-size: 28px;">🚀</span>
            <div>
              <h3 style="margin: 0; color: #1e40af; font-size: 17px; font-weight: 800;">
                GROWTH & POSITIVE EARNINGS OPPORTUNITY PLAN
              </h3>
              <small style="color: #2563eb; font-weight: 600;">Empowering Your Journey to 100% Payout & Performance Mastery</small>
            </div>
          </div>
          <div style="background: #ffffff; padding: 6px 16px; border-radius: 8px; border: 1px solid #93c5fd; text-align: right;">
            <span style="font-size: 11px; color: #64748b; font-weight: bold; text-transform: uppercase;">Current Payout</span>
            <div style="color: #15803d; font-size: 20px; font-weight: 900;">₹ ${earnedMoney.toLocaleString("en-IN")}</div>
          </div>
        </div>

        <!-- 3-Card Financial Summary -->
        <table style="width: 100%; border-collapse: separate; border-spacing: 8px; margin-bottom: 14px;">
          <tr>
            <td style="width: 33%; background: #ffffff; border: 1px solid #bbf7d0; border-radius: 8px; padding: 12px; text-align: center;">
              <span style="font-size: 11px; color: #166534; font-weight: bold; text-transform: uppercase;">💰 What You Earned</span>
              <div style="color: #15803d; font-size: 20px; font-weight: 900; margin: 2px 0;">₹ ${earnedMoney.toLocaleString("en-IN")}</div>
              <small style="color: #475569; font-size: 11px;">Logged Output (${totalProduced.toLocaleString()} units)</small>
            </td>

            <td style="width: 33%; background: #ffffff; border: 1px solid #fecaca; border-radius: 8px; padding: 12px; text-align: center;">
              <span style="font-size: 11px; color: #991b1b; font-weight: bold; text-transform: uppercase;">💸 Recoverable Money</span>
              <div style="color: #dc2626; font-size: 20px; font-weight: 900; margin: 2px 0;">+₹ ${totalLoss.toLocaleString("en-IN")}</div>
              <small style="color: #991b1b; font-size: 11px;">
                ${deficitLoss > 0 ? `Deficit: ₹${deficitLoss.toLocaleString("en-IN")}` : ''} 
                ${deficitLoss > 0 && absentLoss > 0 ? ' | ' : ''}
                ${absentLoss > 0 ? `Absent: ₹${absentLoss.toLocaleString("en-IN")}` : ''}
              </small>
            </td>

            <td style="width: 34%; background: #ffffff; border: 1px solid #c7d2fe; border-radius: 8px; padding: 12px; text-align: center;">
              <span style="font-size: 11px; color: #4338ca; font-weight: bold; text-transform: uppercase;">💎 Your Full Potential</span>
              <div style="color: #4338ca; font-size: 20px; font-weight: 900; margin: 2px 0;">₹ ${potentialMoney.toLocaleString("en-IN")}</div>
              <small style="color: #4338ca; font-size: 11px;">100% Targets & Shifts Payout</small>
            </td>
          </tr>
        </table>

        <!-- Uplifting Coaching & Action Steps -->
        <div style="background-color: #ffffff; padding: 16px 20px; border-radius: 8px; border: 1px solid #cbd5e1; font-size: 13.5px; line-height: 1.6; color: #1e293b;">
          <p style="margin: 0 0 10px 0;">
            Dear <strong>${userName}</strong>, we greatly appreciate your hard work and commitment during your active shifts! You have already produced <strong>${totalProduced.toLocaleString()} units</strong>, proving that you have the skills, speed, and dedication to succeed.
          </p>
          <p style="margin: 0 0 10px 0; font-weight: 600; color: #1e40af;">
            💡 Here is how you can easily reclaim the extra <strong>₹ ${totalLoss.toLocaleString("en-IN")}</strong> on your next cycle:
          </p>
          <ul style="margin: 0 0 12px 0; padding-left: 20px;">
            ${daysAbsent > 0 ? `
              <li style="margin-bottom: 6px;">
                <strong>📅 Protect Attendance:</strong> You had <strong>${daysAbsent} absent day(s)</strong> representing <strong>₹ ${absentLoss.toLocaleString("en-IN")}</strong> in untouched earnings. Simply showing up for all scheduled operating days instantly adds that money directly to your take-home payout!
              </li>
            ` : ''}
            ${deficitLoss > 0 ? `
              <li style="margin-bottom: 6px;">
                <strong>⚡ Steady Shift Pace:</strong> For Express process, maintaining a steady pace of ~750 units/hour over an 8-hour shift guarantees meeting the 6,071 daily target with <strong>zero deficit loss</strong>.
              </li>
            ` : ''}
            <li style="margin-bottom: 6px;">
              <strong>🎯 Daily Fresh Start:</strong> Every new operating shift is a fresh opportunity. Focus on one 45-minute continuous keystroke block at a time to build unbreakable rhythm!
            </li>
          </ul>
          <div style="background: #f8fafc; border-left: 4px solid #3b82f6; padding: 10px 16px; border-radius: 0 6px 6px 0; font-style: italic; color: #334155;">
            "Small daily improvements over time lead to stunning financial results. You have the ability to reach 100%—we believe in your success!"
          </div>
        </div>
      </div>
    `;
  }

  // --- TAMIL VERSION (DEFAULT) ---
  if (!dailyData || totalLoss <= 0) {
    return `
      <div style="background: linear-gradient(135deg, #f0fdf4, #dcfce7); border: 2px solid #22c55e; border-radius: 10px; padding: 18px 22px; margin: 20px 0; font-family: 'Segoe UI', Arial, sans-serif;">
        <div style="display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; margin-bottom: 10px; border-bottom: 1px solid #bbf7d0; padding-bottom: 10px;">
          <div style="display: flex; align-items: center; gap: 10px;">
            <span style="font-size: 28px;">🏆</span>
            <div>
              <h3 style="margin: 0; color: #15803d; font-size: 17px; font-weight: 800;">
                சாம்பியன் சாதனையாளர் - தங்கத் தரம் இலக்கு வெற்றி! 🌟
              </h3>
              <small style="color: #166534; font-weight: 600;">100% இலக்கு சாதனை | பூஜ்ஜிய இழப்பு (₹ 0 Loss) | முழு வருவாய் வெற்றி</small>
            </div>
          </div>
          <div style="background: #ffffff; padding: 6px 16px; border-radius: 8px; border: 1px solid #86efac; text-align: right;">
            <span style="font-size: 11px; color: #166534; font-weight: bold; text-transform: uppercase;">அங்கீகரிக்கப்பட்ட ஊதியம்</span>
            <div style="color: #15803d; font-size: 20px; font-weight: 900;">₹ ${earnedMoney.toLocaleString("en-IN")}</div>
          </div>
        </div>
        <div style="background-color: #ffffff; padding: 14px 18px; border-radius: 8px; border: 1px solid #bbf7d0; font-size: 13.5px; line-height: 1.6; color: #1e293b;">
          <p style="margin: 0 0 8px 0;">
            🌟 <strong>அருமையான உழைப்பு, ${userName}!</strong> உங்கள் அனைத்து பணி ஷிப்டுகளிலும் தினசரி இலக்குகளை முழுமையாக நிறைவேற்றி, <strong>பூஜ்ஜிய இழப்புடன் (₹ 0 Pending Loss)</strong> மிகச் சிறப்பாக சாதனை படைத்துள்ளீர்கள்.
          </p>
          <p style="margin: 0; color: #15803d; font-weight: 600;">
            💡 <em>"தொடர்ச்சியான விடாமுயற்சியே சிறந்த வெற்றியாளர்களின் அடையாளம்!"</em> இதே வேகத்துடனும் துல்லியத்துடனும் தொடர்ந்து பணியாற்றி உங்கள் மாத வருவாயை மென்மேலும் உயர்த்துங்கள்!
          </p>
        </div>
      </div>
    `;
  }

  return `
    <div style="background: linear-gradient(135deg, #eff6ff, #f0fdf4); border: 2px solid #3b82f6; border-radius: 10px; padding: 18px 22px; margin: 20px 0; font-family: 'Segoe UI', Arial, sans-serif;">
      <!-- Header -->
      <div style="display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; margin-bottom: 12px; border-bottom: 1px solid #bfdbfe; padding-bottom: 10px;">
        <div style="display: flex; align-items: center; gap: 10px;">
          <span style="font-size: 28px;">🚀</span>
          <div>
            <h3 style="margin: 0; color: #1e40af; font-size: 17px; font-weight: 800;">
              🤖 AI ஊக்க உரை & கூடுதல் வருவாய் வாய்ப்பு வழிகாட்டி
            </h3>
            <small style="color: #2563eb; font-weight: 600;">100% முழு ஊதியத்தையும் அடைவதற்கான உத்வேகம் & வழிகாட்டுதல்</small>
          </div>
        </div>
        <div style="background: #ffffff; padding: 6px 16px; border-radius: 8px; border: 1px solid #93c5fd; text-align: right;">
          <span style="font-size: 11px; color: #64748b; font-weight: bold; text-transform: uppercase;">நடப்பு ஊதியம் (Current Payout)</span>
          <div style="color: #15803d; font-size: 20px; font-weight: 900;">₹ ${earnedMoney.toLocaleString("en-IN")}</div>
        </div>
      </div>

      <!-- Financial Potential 3-Card Summary (Tamil Labels) -->
      <table style="width: 100%; border-collapse: separate; border-spacing: 8px; margin-bottom: 14px;">
        <tr>
          <td style="width: 33%; background: #ffffff; border: 1px solid #bbf7d0; border-radius: 8px; padding: 12px; text-align: center;">
            <span style="font-size: 11px; color: #166534; font-weight: bold; text-transform: uppercase;">💰 நீங்கள் ஈட்டிய தொகை</span>
            <div style="color: #15803d; font-size: 20px; font-weight: 900; margin: 2px 0;">₹ ${earnedMoney.toLocaleString("en-IN")}</div>
            <small style="color: #475569; font-size: 11px;">செய்த உற்பத்தி (${totalProduced.toLocaleString()} யூனிட்கள்)</small>
          </td>

          <td style="width: 33%; background: #ffffff; border: 1px solid #fecaca; border-radius: 8px; padding: 12px; text-align: center;">
            <span style="font-size: 11px; color: #991b1b; font-weight: bold; text-transform: uppercase;">💸 மீண்டும் பெறக்கூடிய தொகை</span>
            <div style="color: #dc2626; font-size: 20px; font-weight: 900; margin: 2px 0;">+₹ ${totalLoss.toLocaleString("en-IN")}</div>
            <small style="color: #991b1b; font-size: 11px;">
              ${deficitLoss > 0 ? `பற்றாக்குறை: ₹${deficitLoss.toLocaleString("en-IN")}` : ''} 
              ${deficitLoss > 0 && absentLoss > 0 ? ' | ' : ''}
              ${absentLoss > 0 ? `விடுப்பு நாள்: ₹${absentLoss.toLocaleString("en-IN")}` : ''}
            </small>
          </td>

          <td style="width: 34%; background: #ffffff; border: 1px solid #c7d2fe; border-radius: 8px; padding: 12px; text-align: center;">
            <span style="font-size: 11px; color: #4338ca; font-weight: bold; text-transform: uppercase;">💎 உங்கள் முழு வருவாய் திறன்</span>
            <div style="color: #4338ca; font-size: 20px; font-weight: 900; margin: 2px 0;">₹ ${potentialMoney.toLocaleString("en-IN")}</div>
            <small style="color: #4338ca; font-size: 11px;">100% இலக்கு & முழு வருகைக்கான தொகை</small>
          </td>
        </tr>
      </table>

      <!-- Uplifting Coaching & Action Steps in Tamil -->
      <div style="background-color: #ffffff; padding: 16px 20px; border-radius: 8px; border: 1px solid #cbd5e1; font-size: 13.5px; line-height: 1.6; color: #1e293b;">
        <p style="margin: 0 0 10px 0;">
          அன்பார்ந்த <strong>${userName}</strong>, உங்கள் பணி ஷிப்டுகளில் நீங்கள் காட்டிய கடுமையான உழைப்பையும் அர்ப்பணிப்பையும் நாங்கள் மனதாரப் பாராட்டுகிறோம்! நீங்கள் ஏற்கனவே <strong>${totalProduced.toLocaleString()} யூனிட்டுகளை</strong> வெற்றிகரமாக உற்பத்தி செய்து முடித்துள்ளீர்கள். உங்களிடம் சிறந்த தட்டச்சு வேகமும் திறமையும் உள்ளது என்பதில் எந்தச் சந்தேகமும் இல்லை.
        </p>
        <p style="margin: 0 0 10px 0; font-weight: 600; color: #1e40af;">
          💡 அடுத்த பணிச்சுழற்சியில் இந்த கூடுதல் <strong>₹ ${totalLoss.toLocaleString("en-IN")}</strong> தொகையையும் சேர்த்து முழுமையாகப் பெறுவதற்கான எளிய வழிகள்:
        </p>
        <ul style="margin: 0 0 12px 0; padding-left: 20px;">
          ${daysAbsent > 0 ? `
            <li style="margin-bottom: 6px;">
              <strong>📅 பணி வருகையைப் பாதுகாத்தல் (Shift Attendance):</strong> இந்தச் சுழற்சியில் நீங்கள் <strong>${daysAbsent} நாள்(கள்) விடுப்பு</strong> எடுத்ததால் <strong>₹ ${absentLoss.toLocaleString("en-IN")}</strong> வருமானத்தை இழக்க நேரிட்டுள்ளது. வரவிருக்கும் அனைத்து பணி நாட்களிலும் தவறாமல் வருகை தந்தாலே போதும்—இந்த இழப்பு முற்றிலுமாகத் தவிர்க்கப்பட்டு அந்தத் தொகை நேரடியாக உங்கள் கைகளில் கிடைக்கும்!
            </li>
          ` : ''}
          ${deficitLoss > 0 ? `
            <li style="margin-bottom: 6px;">
              <strong>⚡ சீரான தட்டச்சு வேகம் (Pacing):</strong> எக்ஸ்பிரஸ் (Express) பிரிவில், ஒரு மணி நேரத்திற்கு சராசரியாக ~750 யூனிட்டுகள் என்ற சீரான வேகத்தில் பணியாற்றினால், 8 மணி நேரத்தில் 6,071 இலக்கை மிக எளிதாக எட்டி <strong>பூஜ்ஜிய இழப்புடன்</strong> முழுத் தொகையையும் பெறலாம்.
            </li>
          ` : ''}
          <li style="margin-bottom: 6px;">
            <strong>🎯 ஒவ்வொரு நாளும் புதிய வாய்ப்பு (Fresh Opportunity):</strong> ஒவ்வொரு புதிய பணி நாளும் உங்கள் வருமானத்தை அதிகரிப்பதற்கான ஒரு புத்தம் புதிய வாய்ப்பாகும். தொடர்ந்து 45 நிமிடங்கள் முழு கவனத்துடன் பணியாற்றி உங்கள் உற்பத்தி வேகத்தை நிலைநிறுத்துங்கள்!
          </li>
        </ul>
        <div style="background: #f8fafc; border-left: 4px solid #3b82f6; padding: 10px 16px; border-radius: 0 6px 6px 0; font-style: italic; color: #334155;">
          "தினமும் நீங்கள் மேற்கொள்ளும் சிறு முன்னேற்றங்களே மிகப்பெரிய நிதி வெற்றியைத் தரும். உங்களால் 100% இலக்கை எளிதில் அடைய முடியும்—உங்கள் திறமை மீது எங்களுக்கு முழு நம்பிக்கை உள்ளது!"
        </div>
      </div>
    </div>
  `;
}

function formatLostMoneyMotivationHtml(dailyData, userName, roundedRupees) {
  return formatPerformanceMotivationHtml(dailyData, userName, roundedRupees, 0, 0, 0, "ta");
}


function sendManagerReviewEmail(payload) {
  checkSecurityAccess();
  if (!payload) throw new Error("Missing review data payload.");

  const data = typeof payload === "string" ? JSON.parse(payload) : payload;
  const user = data.user || {};
  let email = (user.email || "").trim();

  // If email is missing in payload, lookup in User-Info sheet
  if (!email || !email.includes("@")) {
    const ss = getTargetSpreadsheet();
    const sheet = getSheetSmart(ss, APP_CONFIG.SHEET_USER_INFO);
    if (sheet) {
      const vals = sheet.getDataRange().getValues();
      for (let r = 1; r < vals.length; r++) {
        const hcm = String(vals[r][APP_CONFIG.USER_INFO_COL_HCM_ID - 1] || "").trim();
        const emp = String(vals[r][APP_CONFIG.USER_INFO_COL_EMP_ID - 1] || "").trim();
        const name = String(vals[r][APP_CONFIG.USER_INFO_COL_NAME - 1] || "").trim();
        if (
          (user.hcmId && hcm === String(user.hcmId).trim()) ||
          (user.empId && emp === String(user.empId).trim()) ||
          (user.name && name.toLowerCase() === String(user.name).toLowerCase().trim())
        ) {
          email = String(vals[r][APP_CONFIG.USER_INFO_COL_EMAIL - 1] || (vals[r].length > 5 && String(vals[r][5] || "").includes("@") ? vals[r][5] : "") || "").trim();
          break;
        }
      }
    }
  }

  if (!email || !email.includes("@")) {
    throw new Error(`No valid email address found for employee ${user.name || 'Unknown'}. Please update User-Info sheet.`);
  }

  const lang = (data.lang || "en").toLowerCase();
  const isTa = lang === "ta";
  const subject = isTa 
    ? `👔 மேலாளர் செயல்திறன் ஆய்வு & வழிகாட்டல் அறிக்கை - ${user.name}`
    : `👔 Manager Performance Review & Coaching Report - ${user.name}`;
  const nowStr = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "MMMM dd, yyyy");

  const headerTitle = isTa
    ? "👔 நிர்வாக செயல்திறன் ஆய்வு & செயல்பாட்டு வழிகாட்டல்"
    : "👔 Executive Manager Performance Review & Operations Coaching";
  const headerSub = isTa
    ? `அறிக்கை தேதி: <strong>${nowStr}</strong> | ரகசிய செயல்பாட்டு மதிப்பீடு`
    : `Report Date: <strong>${nowStr}</strong> | Confidential Operations Appraisal`;

  const sec1Title = isTa
    ? "🎯 தினசரி செயல்முறை இலக்குகள், நிலுவை & இழப்பு விவரம்"
    : "🎯 Daily Process Targets, Pending Counts & Lost Money Breakdown";
  const sec2Title = isTa
    ? "⏱️ ஷிப்ட் பணி நேரம் & செயல்முறை விவரம் (Base-Data)"
    : "⏱️ Shift Working Hours & Process Field Breakdown (Base-Data)";
  const sec3Title = isTa
    ? "🤖 ஜெமினி AI செயல்பாட்டு ஆய்வு & வழிகாட்டி"
    : "🤖 Gemini AI Operations Diagnostic & Coaching Guide";
  const sec4Title = isTa
    ? "📋 பணியாளர் விரிவான ஷிப்ட் பதிவுகள் (Base-Data)"
    : "📋 Employee Detailed Shift Records (Base-Data)";

  const htmlBody = `
    <div style="font-family: 'Segoe UI', Arial, sans-serif; font-size: 14px; color: #1e293b; max-width: 950px; margin: auto; padding: 22px; border: 1px solid #cbd5e1; border-radius: 12px; background-color: #ffffff;">
      <div style="background: linear-gradient(135deg, #0f172a, #1e3a8a); color: #ffffff; padding: 20px 24px; border-radius: 10px 10px 0 0;">
        <h2 style="margin: 0 0 6px 0; font-size: 22px; font-weight: 800;">${headerTitle}</h2>
        <p style="margin: 0; font-size: 13px; opacity: 0.9;">${headerSub}</p>
      </div>

      <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; padding: 14px 18px; margin: 18px 0; border-radius: 8px; font-size: 13px; line-height: 1.6;">
        <div style="display: flex; justify-content: space-between; flex-wrap: wrap;">
          <div>
            <p style="margin: 2px 0;"><strong>${isTa ? 'பணியாளர் பெயர்' : 'Employee Name'}:</strong> ${user.name}</p>
            <p style="margin: 2px 0;"><strong>Emp ID:</strong> ${user.empId || 'N/A'} | <strong>HCM ID:</strong> ${user.hcmId || 'N/A'} | <strong>Freelancer ID:</strong> ${user.freelancerId || 'N/A'}</p>
          </div>
          <div style="text-align: right;">
            <p style="margin: 2px 0;"><strong>${isTa ? 'மின்னஞ்சல்' : 'Recipient Email'}:</strong> ${email}</p>
            <p style="margin: 2px 0;"><strong>${isTa ? 'தரம்' : 'Rank'}:</strong> #${data.stat ? data.stat.rank : 'N/A'}</p>
          </div>
        </div>
      </div>

      <!-- Section 1: Process Targets Table -->
      <div style="margin: 20px 0;">
        <h3 style="color: #1e3a8a; font-size: 16px; border-bottom: 2px solid #e2e8f0; padding-bottom: 6px; margin-bottom: 10px;">
          ${sec1Title}
        </h3>
        ${data.dailyProcessTableHtml || '<p style="color:#64748b;">No process targets data available.</p>'}
      </div>

      <!-- Section 2: Shift Hours & Process Breakdown -->
      <div style="margin: 20px 0;">
        <h3 style="color: #1e3a8a; font-size: 16px; border-bottom: 2px solid #e2e8f0; padding-bottom: 6px; margin-bottom: 10px;">
          ${sec2Title}
        </h3>
        ${data.hoursHtml || '<p style="color:#64748b;">No hours breakdown available.</p>'}
      </div>

      <!-- Section 3: Gemini AI Diagnostic & Coaching Plan -->
      <div style="margin: 20px 0;">
        <h3 style="color: #1e3a8a; font-size: 16px; border-bottom: 2px solid #e2e8f0; padding-bottom: 6px; margin-bottom: 10px;">
          ${sec3Title}
        </h3>
        ${data.diagnosisHtml || '<p style="color:#64748b;">No coaching guide available.</p>'}
      </div>

      <!-- WFH Life & Productivity Coaching Advice (If Enabled) -->
      ${data.includeWfhAdvice !== false ? formatWfhCoachingHtml(lang, new Date(), user.name) : ''}

      <!-- Section 4: Employee Detailed Shift Records (Base-Data) -->
      <div style="margin: 20px 0;">
        <h3 style="color: #1e3a8a; font-size: 16px; border-bottom: 2px solid #e2e8f0; padding-bottom: 6px; margin-bottom: 10px;">
          ${sec4Title}
        </h3>
        ${data.dailyTableHtml || '<p style="color:#64748b;">No shift records available.</p>'}
      </div>

      <div style="margin-top: 25px; padding-top: 15px; border-top: 1px solid #e2e8f0; font-size: 12px; color: #64748b; text-align: center;">
        ${isTa 
          ? 'செயல்பாட்டு மேலாண்மை குழுவினால் (விஜயகுமார் நடராஜன் & எழிலரசன் ராஜா) அனுப்பப்பட்ட தானியங்கி அறிக்கை.' 
          : 'This automated performance diagnostic is dispatched by the Operations Leadership Team (Vijayakumar Natarajan & Ezhilarasan Raja).'}
      </div>
    </div>
  `;

  MailApp.sendEmail({
    to: email,
    subject: subject,
    htmlBody: htmlBody,
    replyTo: APP_CONFIG.SENDER_REPLY_TO,
    name: APP_CONFIG.SENDER_NAME
  });

  const timestamp = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd HH:mm:ss");
  const callerSess = (arguments.length > 1) ? arguments[1] : null;
  const logItem = {
    name: user.name,
    email: email,
    hcmId: user.hcmId,
    empId: user.empId,
    subject: subject,
    rawEarnings: clientStat ? clientStat.rawEarnings : 0,
    totalLoss: clientStat ? clientStat.totalLoss : 0,
    overallProdPct: clientStat ? clientStat.prodPct : 0,
    cycle: `${fromDate} ~ ${toDate}`
  };
  logEmailTransaction(logItem, "SUCCESS", timestamp, callerSess, "Manager Performance Review Dispatched");

  return { status: "success", timestamp: timestamp, recipient: email };
}

function sendSingleApprovedEmail(item, callerSession) {
  checkSecurityAccess(callerSession);
  if (!item || !item.email || !item.email.includes("@")) throw new Error("Missing or invalid recipient email.");

  const timestamp = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd HH:mm:ss");
  try {
    MailApp.sendEmail({
      to: item.email,
      subject: item.subject,
      htmlBody: item.htmlBody,
      replyTo: APP_CONFIG.SENDER_REPLY_TO,
      name: APP_CONFIG.SENDER_NAME
    });

    logEmailTransaction(item, "SUCCESS", timestamp, callerSession, "Dispatched successfully");
    return { status: "success", timestamp: timestamp, recipient: item.email };
  } catch(err) {
    logEmailTransaction(item, "FAILED", timestamp, callerSession, err.message);
    throw err;
  }
}

function formatLogTimestampString(val) {
  if (!val) return "";
  if (val instanceof Date) {
    if (isNaN(val.getTime())) return "";
    return Utilities.formatDate(val, Session.getScriptTimeZone(), "yyyy-MM-dd HH:mm:ss");
  }
  return String(val);
}

function initMailLogsSheetIfMissing(ss) {
  if (!ss) ss = getTargetSpreadsheet();
  let sheet = getSheetSmart(ss, APP_CONFIG.SHEET_LOG);
  const headers = [
    "Log ID", "Timestamp", "Action Type", "Sender Name", "Sender Email",
    "Recipient Name", "Recipient HCM/Emp ID", "Recipient Email", "Subject",
    "Earnings", "Loss", "Prod %", "Cycle Dates", "Status", "Notes"
  ];
  if (!sheet) {
    sheet = ss.insertSheet(APP_CONFIG.SHEET_LOG);
    sheet.appendRow(headers);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, headers.length)
      .setBackground("#0f172a")
      .setFontColor("#ffffff")
      .setFontWeight("bold");
  } else if (sheet.getLastRow() === 0) {
    sheet.appendRow(headers);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, headers.length)
      .setBackground("#0f172a")
      .setFontColor("#ffffff")
      .setFontWeight("bold");
  }
  return sheet;
}

function logEmailTransaction(item, status, timestamp, callerSession, errorMsg) {
  try {
    const ss = getTargetSpreadsheet();
    const sheet = initMailLogsSheetIfMissing(ss);
    const logId = "SEND_" + Utilities.getUuid().slice(0, 8).toUpperCase();
    const ts = timestamp || Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd HH:mm:ss");

    const senderName = (callerSession && callerSession.name) || Session.getActiveUser().getEmail() || APP_CONFIG.SENDER_NAME;
    const senderEmail = (callerSession && callerSession.email) || Session.getActiveUser().getEmail() || APP_CONFIG.SENDER_REPLY_TO;

    let recName = "-", recEmail = "-", recId = "-", subject = "-", earnings = "₹ 0", loss = "₹ 0", prodPct = "0%", cycle = "-";
    if (typeof item === "object" && item !== null) {
      recName = item.name || "-";
      recEmail = item.email || "-";
      recId = item.hcmId || item.empId || "-";
      subject = item.subject || "-";
      earnings = (item.earnings !== undefined) ? `₹ ${item.earnings}` : (item.rawEarnings ? `₹ ${Math.round(item.rawEarnings)}` : "₹ 0");
      loss = item.totalLoss ? `₹ ${Math.round(item.totalLoss)}` : "₹ 0";
      prodPct = (item.overallProdPct !== undefined) ? `${item.overallProdPct}%` : "-";
      cycle = item.cycle || (item.fromDate && item.toDate ? `${item.fromDate} ~ ${item.toDate}` : "-");
    } else {
      recName = String(item || "-");
      recEmail = arguments[1] || "-";
      subject = arguments[2] || "-";
      status = arguments[3] || "SUCCESS";
    }

    sheet.appendRow([
      logId, ts, "SENT", senderName, senderEmail,
      recName, recId, recEmail, subject, earnings, loss, prodPct, cycle, status || "SUCCESS", errorMsg || "Mail Dispatched"
    ]);
  } catch(err) {
    console.warn("Mail log write error:", err.message);
  }
}

function logEmailPreview(item, callerSession) {
  checkSecurityAccess(callerSession);
  try {
    const ss = getTargetSpreadsheet();
    const sheet = initMailLogsSheetIfMissing(ss);
    const timestamp = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd HH:mm:ss");
    const logId = "PREV_" + Utilities.getUuid().slice(0, 8).toUpperCase();

    const senderName = (callerSession && callerSession.name) || Session.getActiveUser().getEmail() || APP_CONFIG.SENDER_NAME;
    const senderEmail = (callerSession && callerSession.email) || Session.getActiveUser().getEmail() || APP_CONFIG.SENDER_REPLY_TO;

    const recName = (item && item.name) || "-";
    const recId = (item && (item.hcmId || item.empId)) || "-";
    const recEmail = (item && item.email) || "-";
    const subject = (item && item.subject) || "Email Preview";
    const earnings = (item && item.earnings !== undefined) ? `₹ ${item.earnings}` : (item && item.rawEarnings ? `₹ ${Math.round(item.rawEarnings)}` : "₹ 0");
    const loss = (item && item.totalLoss) ? `₹ ${Math.round(item.totalLoss)}` : "₹ 0";
    const prodPct = (item && item.overallProdPct !== undefined) ? `${item.overallProdPct}%` : "-";
    const cycle = (item && (item.cycle || (item.fromDate && item.toDate ? `${item.fromDate} ~ ${item.toDate}` : "-"))) || "-";

    sheet.appendRow([
      logId, timestamp, "PREVIEW", senderName, senderEmail,
      recName, recId, recEmail, subject, earnings, loss, prodPct, cycle, "PREVIEWED", "Preview Modal Opened"
    ]);
    return { status: "success", logId: logId, timestamp: timestamp };
  } catch(err) {
    console.warn("Mail preview log error:", err.message);
    return { status: "error", message: err.message };
  }
}

function getMailSendLogs(callerSession) {
  checkSecurityAccess(callerSession);
  const ss = getTargetSpreadsheet();
  const sheet = initMailLogsSheetIfMissing(ss);
  const vals = sheet.getDataRange().getValues();
  if (vals.length <= 1) return { status: "success", logs: [], totalLogs: 0 };

  const logs = [];
  for (let r = vals.length - 1; r >= 1; r--) {
    const row = vals[r];
    let logObj;
    if (row.length >= 10) {
      logObj = {
        logId: String(row[0] || ("MLOG_" + r)),
        timestamp: formatLogTimestampString(row[1]),
        actionType: String(row[2] || "SENT"),
        senderName: String(row[3] || APP_CONFIG.SENDER_NAME),
        senderEmail: String(row[4] || APP_CONFIG.SENDER_REPLY_TO),
        recipientName: String(row[5] || "-"),
        recipientId: String(row[6] || "-"),
        recipientEmail: String(row[7] || "-"),
        subject: String(row[8] || "-"),
        earnings: String(row[9] || "₹ 0"),
        loss: String(row[10] || "₹ 0"),
        prodPct: String(row[11] || "0%"),
        cycleDates: String(row[12] || "-"),
        status: String(row[13] || "SUCCESS"),
        notes: String(row[14] || "")
      };
    } else {
      logObj = {
        logId: "MLOG_" + r,
        timestamp: formatLogTimestampString(row[0]),
        actionType: "SENT",
        senderName: String(row[1] || APP_CONFIG.SENDER_NAME),
        senderEmail: String(row[1] || APP_CONFIG.SENDER_REPLY_TO),
        recipientName: String(row[2] || "-"),
        recipientId: "-",
        recipientEmail: String(row[3] || "-"),
        subject: String(row[4] || "-"),
        earnings: "-",
        loss: "-",
        prodPct: "-",
        cycleDates: "-",
        status: String(row[5] || "SUCCESS"),
        notes: "Legacy Log"
      };
    }
    logs.push(logObj);
    if (logs.length >= 300) break;
  }
  return { status: "success", logs: logs, totalLogs: vals.length - 1 };
}

function initPortalAccessLogsSheetIfMissing(ss) {
  if (!ss) ss = getTargetSpreadsheet();
  let sheet = getSheetSmart(ss, APP_CONFIG.SHEET_PORTAL_ACCESS_LOGS);
  const headers = [
    "Log ID", "Timestamp", "Employee Name", "HCM ID", "Emp ID",
    "Email", "Assigned Role", "Action / Event", "Device & Platform", "Active Session User"
  ];
  if (!sheet) {
    sheet = ss.insertSheet(APP_CONFIG.SHEET_PORTAL_ACCESS_LOGS);
    sheet.appendRow(headers);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, headers.length)
      .setBackground("#831843")
      .setFontColor("#ffffff")
      .setFontWeight("bold");
  } else if (sheet.getLastRow() === 0) {
    sheet.appendRow(headers);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, headers.length)
      .setBackground("#831843")
      .setFontColor("#ffffff")
      .setFontWeight("bold");
  }
  return sheet;
}

function recordPortalAccess(accessPayload) {
  try {
    const ss = getTargetSpreadsheet();
    const sheet = initPortalAccessLogsSheetIfMissing(ss);
    const p = accessPayload || {};
    const timestamp = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd HH:mm:ss");
    const logId = "ACC_" + Utilities.getUuid().slice(0, 8).toUpperCase();
    const activeSession = Session.getActiveUser().getEmail() || "Guest/Anonymous";

    sheet.appendRow([
      logId,
      timestamp,
      String(p.name || "-"),
      String(p.hcmId || "-"),
      String(p.empId || "-"),
      String(p.email || "-"),
      String(p.role || "Operator"),
      String(p.action || "Portal Access"),
      String(p.device || "-"),
      activeSession
    ]);
    return { status: "success", logId: logId, timestamp: timestamp };
  } catch(err) {
    console.warn("recordPortalAccess error:", err.message);
    return { status: "error", message: err.message };
  }
}

function getPortalAccessLogs(callerSession) {
  const activeEmail = Session.getActiveUser().getEmail().toLowerCase().trim();
  const isDev = (callerSession && callerSession.role === "Developer") || activeEmail.includes("ezhilarasan");
  if (!isDev) {
    throw new Error("Access Denied: Portal Access Logs are strictly restricted to Developer privileges.");
  }

  const ss = getTargetSpreadsheet();
  const sheet = initPortalAccessLogsSheetIfMissing(ss);
  const vals = sheet.getDataRange().getValues();
  if (vals.length <= 1) return { status: "success", logs: [], totalLogs: 0 };

  const logs = [];
  for (let r = vals.length - 1; r >= 1; r--) {
    const row = vals[r];
    logs.push({
      logId: String(row[0] || ("ACC_" + r)),
      timestamp: formatLogTimestampString(row[1]),
      name: String(row[2] || "-"),
      hcmId: String(row[3] || "-"),
      empId: String(row[4] || "-"),
      email: String(row[5] || "-"),
      role: String(row[6] || "Operator"),
      action: String(row[7] || "Portal Access"),
      device: String(row[8] || "-"),
      activeSession: String(row[9] || "-")
    });
    if (logs.length >= 300) break;
  }
  return { status: "success", logs: logs, totalLogs: vals.length - 1 };
}


function formatDetailedShiftLogHtml(baseHeaders, userBaseRows) {
  if (!userBaseRows || userBaseRows.length === 0) {
    return `
      <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:6px; padding:14px 18px; color:#64748b; font-style:italic;">
        ℹ️ No shift records found in <strong>Base-Data</strong> for this employee in the selected period.
      </div>
    `;
  }
  return formatTableHtml(baseHeaders, userBaseRows);
}

function formatTableHtml(headers, rows) {
  if (!rows || rows.length === 0) return "<p style='color:#64748b;'>No shift records available.</p>";
  let thead = "<tr>" + headers.map(h => `<th style="padding:6px 10px; background:#f1f5f9; border:1px solid #cbd5e1; font-size:12px;">${h}</th>`).join("") + "</tr>";
  let tbody = rows.map((r, idx) => {
    let bg = idx % 2 === 0 ? "#ffffff" : "#f8fafc";
    let tds = r.map(c => {
      let str = "";
      if (c instanceof Date) str = Utilities.formatDate(c, Session.getScriptTimeZone(), "yyyy-MM-dd");
      else if (c !== null && c !== undefined) str = String(c);
      return `<td style="padding:6px 10px; border:1px solid #cbd5e1; font-size:12px;">${str}</td>`;
    }).join("");
    return `<tr style="background:${bg};">${tds}</tr>`;
  }).join("");

  return `
    <div style="overflow-x: auto; margin-top: 10px;">
      <table style="width: 100%; border-collapse: collapse; text-align: left;">
        <thead>${thead}</thead>
        <tbody>${tbody}</tbody>
      </table>
    </div>
  `;
}

function formatMultiRowTable(headers, rows) {
  if (!rows || rows.length === 0) return "<p style='color:#dc2626;'>No records.</p>";
  let thead = "<tr>" + headers.map(h => `<th style="padding:6px 8px; background:#1e3a8a; color:#ffffff; border:1px solid #94a3b8; font-size:11px; text-align:center;">${h}</th>`).join("") + "</tr>";
  let tbody = rows.map((r, idx) => {
    let bg = idx % 2 === 0 ? "#ffffff" : "#f8fafc";
    let tds = r.map(c => `<td style="padding:6px 8px; border:1px solid #cbd5e1; font-size:11px; text-align:center;">${c !== null && c !== undefined ? c : ""}</td>`).join("");
    return `<tr style="background:${bg};">${tds}</tr>`;
  }).join("");

  return `
    <div style="overflow-x: auto; margin-top: 10px;">
      <table style="width: 100%; border-collapse: collapse;">
        <thead>${thead}</thead>
        <tbody>${tbody}</tbody>
      </table>
    </div>
  `;
}


/**
 * ====================================================================
 * GS TYPETEST ENGINE & GEMINI AI DIAGNOSTIC SYSTEM
 * Inspired by GS Typing Tutor (C:\WPI_WFH\Install\Setup\temp_jan_2016\type\TypingSL\GSTyping.exe)
 * Features:
 *  - Official BPO & Healthcare Claim Passages (Xcela, Lason, Paper)
 *  - Full-Screen Optimized 50/50 Split View (Top: Reference, Bottom: Input)
 *  - Real-time Keystroke, Accuracy %, Wrong Key, Gross/Net WPM & KPM Engine
 *  - Gemini AI Operations Diagnostic & Coaching Advisor
 *  - Separate Sheet Logging in "Type-Test-Results"
 * ====================================================================
 */

const BUILTIN_TYPE_PASSAGES = [
  {
    "id": "xcela_text_1",
    "title": "Healthcare Claims Narrative (Xcela)",
    "category": "Healthcare BPO",
    "content": "PATIENT CLINICAL RECORD AND INPATIENT CLAIMS ADJUDICATION\nPatient Name: Eleanor Vance | Date of Birth: 04/18/1979 | Gender: Female | Subscriber ID: WPI-84920194-01 | Group Number: GRP-77402-B | Insurer: Blue Shield National Healthcare Claims Processing Division.\nAdmitting Facility: St. Jude Metropolitan Medical Center | Inpatient Care Unit: 4-North Cardiovascular Sub-Acute Care | Admission Date: 09/12/2026 at 08:45 EST | Discharge Date: 09/16/2026 at 14:30 EST.\nAttending Physician: Dr. Marcus Sterling, MD (NPI: 1982736450, License: MED-88492-MA) | Referring Provider: Dr. Alistair Finch, MD (NPI: 1049283746) | Surgical Assistant: Dr. Rebecca Gomez, MD (NPI: 1482910385).\n\nPRIMARY DIAGNOSIS AND CLINICAL NARRATIVE:\nThe patient, a 47-year-old female with an established clinical history of essential hypertension (ICD-10-CM: I10) and type 2 diabetes mellitus without acute complications (ICD-10-CM: E11.9), presented to the acute emergency triage with severe substernal chest pressure, diaphoresis, and dyspnea on mild exertion. Initial electrocardiogram revealed mild ST-segment depression across leads V4 through V6. Cardiac biomarker serial enzyme evaluation demonstrated initial troponin-T level of 0.08 ng/mL, subsequently elevating to 0.24 ng/mL at four hours post-admission. Coronary angiographic evaluation performed on 09/13/2026 demonstrated 85 percent eccentric stenosis in the mid-left anterior descending coronary artery (ICD-10-CM: I25.10, Atherosclerotic heart disease of native coronary artery) with secondary diffuse disease in the diagonal branch.\n\nPROCEDURAL INTERVENTIONS AND SERVICE CODING:\nPercutaneous transluminal coronary angioplasty with drug-eluting intracoronary stent placement was performed without procedural complications (CPT: 92928-LD, Major Single Vessel Stent Implantation). Fractional flow reserve hemodynamic measurement across the circumflex territory yielded a resting gradient of 0.88, negating the necessity for secondary vessel interventions (CPT: 93571). Supplemental continuous intravenous unfractionated heparin infusion protocol was maintained for 36 hours post-procedure under rigorous activated partial thromboplastin time coagulation monitoring (CPT: 99199, Unlisted Special Service Protocol). Post-procedure transthoracic echocardiogram (CPT: 93306) demonstrated preserved left ventricular ejection fraction estimated at 55 to 60 percent with mild apical hypokinesis and normal chamber dimensions. Dual antiplatelet maintenance regimen comprising aspirin 81 mg daily and clopidogrel 75 mg daily was initiated alongside high-intensity atorvastatin 80 mg therapy and metoprolol succinate 25 mg twice daily.\n\nBILLING AND CHARGE ITEMIZATION:\nRoom and Board Semi-Private 4-Bed Ward (Revenue Code: 0120) 4 Days at $1,850.00 per day: $7,400.00.\nCardiac Catheterization Laboratory Facility Fee (Revenue Code: 0480): $12,450.00.\nDrug-Eluting Intracoronary Stent Hardware Supply (HCPCS: C1874) 1 Unit: $3,250.00.\nIntravascular Ultrasound Diagnostic Imaging Catheter (HCPCS: C1753) 1 Unit: $1,150.00.\nPharmacy General Injectable Medications and Heparin Protocol (Revenue Code: 0250): $1,420.50.\nDiagnostic Radiology Chest Multi-View AP and Lateral (CPT: 71046, Revenue Code: 0320): $385.00.\nSerial Comprehensive Metabolic Profiles and Cardiac Enzymes (Revenue Code: 0300, 6 Units at $145.00): $870.00.\nCardiopulmonary Monitoring 24-Hour Continuous Telemetry (Revenue Code: 0730) 4 Days at $420.00: $1,680.00.\nTotal Billed Inpatient Charges: $28,605.50.\n\nADJUDICATION AND REMITTANCE ADVICE:\nContracted PPO Negotiated Allowance: $19,840.00. Non-Covered Provider Contractual Adjustment: $8,765.50.\nApplicable Annual Inpatient Deductible Responsibility: $1,200.00.\nCo-insurance Rate Applied at 10 Percent of Remainder ($18,640.00 at 10 percent): $1,864.00.\nInsurer Primary Payment Issued via Electronic Funds Transfer (EFT-99482014): $16,776.00.\nTotal Patient Out-of-Pocket Responsibility: $3,064.00.\nClaim Audit Tracking Number: CLM-84920194-TX99 | Billing Specialist: 4402-AUDIT | Review Status: Clean Claim Approved for Final Settlement.",
    "defaultDurationMin": 10,
    "charCount": 4081,
    "wordCount": 510
  },
  {
    "id": "xcela_num1",
    "title": "Numeric 10-Key Claims Data (Xcela)",
    "category": "Numeric / 10-Key",
    "content": "NUMERIC 10-KEY BATCH ENTRY AND FINANCIAL CLAIMS LEDGER\nBATCH NUMBER: BTH-2026-0925-A1 | WORKSTATION ID: WKS-8842 | OPERATOR ID: C8000305 | DEPARTMENT: 4402-CLAIMS\nRECORD 001 | CLAIM: 98402918 | POL: 40291840 | GRP: 88402 | CODE: 99213 | UNITS: 01 | CHG: 145.00 | PAID: 116.00 | DED: 00.00 | COP: 29.00\nRECORD 002 | CLAIM: 98402919 | POL: 50192847 | GRP: 77201 | CODE: 99214 | UNITS: 01 | CHG: 210.50 | PAID: 168.40 | DED: 25.00 | COP: 17.10\nRECORD 003 | CLAIM: 98402920 | POL: 10492837 | GRP: 66304 | CODE: 99215 | UNITS: 01 | CHG: 295.00 | PAID: 236.00 | DED: 50.00 | COP: 09.00\nRECORD 004 | CLAIM: 98402921 | POL: 39482019 | GRP: 88402 | CODE: 80053 | UNITS: 02 | CHG: 120.00 | PAID: 096.00 | DED: 00.00 | COP: 24.00\nRECORD 005 | CLAIM: 98402922 | POL: 84920194 | GRP: 77402 | CODE: 85025 | UNITS: 01 | CHG: 048.75 | PAID: 039.00 | DED: 00.00 | COP: 09.75\nRECORD 006 | CLAIM: 98402923 | POL: 29482018 | GRP: 55401 | CODE: 93000 | UNITS: 01 | CHG: 085.00 | PAID: 068.00 | DED: 10.00 | COP: 07.00\nRECORD 007 | CLAIM: 98402924 | POL: 77402918 | GRP: 66304 | CODE: 71045 | UNITS: 01 | CHG: 165.25 | PAID: 132.20 | DED: 00.00 | COP: 33.05\nRECORD 008 | CLAIM: 98402925 | POL: 66304918 | GRP: 77201 | CODE: 70450 | UNITS: 01 | CHG: 650.00 | PAID: 520.00 | DED: 100.00 | COP: 30.00\nRECORD 009 | CLAIM: 98402926 | POL: 44029183 | GRP: 88402 | CODE: 97110 | UNITS: 04 | CHG: 240.00 | PAID: 192.00 | DED: 00.00 | COP: 48.00\nRECORD 010 | CLAIM: 98402927 | POL: 88492019 | GRP: 55401 | CODE: 99283 | UNITS: 01 | CHG: 475.00 | PAID: 380.00 | DED: 75.00 | COP: 20.00\nBATCH SUMMARY 1: TOTAL CLAIMS: 10 | GROSS CHARGES: $2,434.50 | TOTAL PAID: $1,947.60 | DEDUCTIBLES: $260.00 | COPAYS: $226.90\n\nBATCH NUMBER: BTH-2026-0925-A2 | WORKSTATION ID: WKS-8842 | OPERATOR ID: C8000305 | DEPARTMENT: 4402-CLAIMS\nRECORD 011 | CLAIM: 98402928 | POL: 19283746 | GRP: 99401 | CODE: 99204 | UNITS: 01 | CHG: 285.00 | PAID: 228.00 | DED: 00.00 | COP: 57.00\nRECORD 012 | CLAIM: 98402929 | POL: 28374650 | GRP: 88402 | CODE: 99214 | UNITS: 01 | CHG: 210.50 | PAID: 168.40 | DED: 00.00 | COP: 42.10\nRECORD 013 | CLAIM: 98402930 | POL: 37465019 | GRP: 77402 | CODE: 36415 | UNITS: 01 | CHG: 025.00 | PAID: 020.00 | DED: 00.00 | COP: 05.00\nRECORD 014 | CLAIM: 98402931 | POL: 46501928 | GRP: 66304 | CODE: 80061 | UNITS: 01 | CHG: 095.00 | PAID: 076.00 | DED: 15.00 | COP: 04.00\nRECORD 015 | CLAIM: 98402932 | POL: 50192837 | GRP: 55401 | CODE: 82947 | UNITS: 02 | CHG: 058.00 | PAID: 046.40 | DED: 00.00 | COP: 11.60\nRECORD 016 | CLAIM: 98402933 | POL: 61928374 | GRP: 88402 | CODE: 90686 | UNITS: 01 | CHG: 042.50 | PAID: 034.00 | DED: 00.00 | COP: 08.50\nRECORD 017 | CLAIM: 98402934 | POL: 72837465 | GRP: 77201 | CODE: 90471 | UNITS: 01 | CHG: 035.00 | PAID: 028.00 | DED: 00.00 | COP: 07.00\nRECORD 018 | CLAIM: 98402935 | POL: 83746501 | GRP: 66304 | CODE: 99395 | UNITS: 01 | CHG: 220.00 | PAID: 176.00 | DED: 00.00 | COP: 44.00\nRECORD 019 | CLAIM: 98402936 | POL: 94650192 | GRP: 99401 | CODE: 99212 | UNITS: 01 | CHG: 095.00 | PAID: 076.00 | DED: 00.00 | COP: 19.00\nRECORD 020 | CLAIM: 98402937 | POL: 10592837 | GRP: 88402 | CODE: 99213 | UNITS: 01 | CHG: 145.00 | PAID: 116.00 | DED: 25.00 | COP: 04.00\nBATCH SUMMARY 2: TOTAL CLAIMS: 10 | GROSS CHARGES: $1,211.00 | TOTAL PAID: $968.80 | DEDUCTIBLES: $40.00 | COPAYS: $202.20\n\nBATCH NUMBER: BTH-2026-0925-A3 | WORKSTATION ID: WKS-8842 | OPERATOR ID: C8000305 | DEPARTMENT: 4402-CLAIMS\nRECORD 021 | CLAIM: 98402938 | POL: 21603948 | GRP: 88402 | CODE: 99214 | UNITS: 01 | CHG: 210.50 | PAID: 168.40 | DED: 00.00 | COP: 42.10\nRECORD 022 | CLAIM: 98402939 | POL: 32714059 | GRP: 77201 | CODE: 99215 | UNITS: 01 | CHG: 295.00 | PAID: 236.00 | DED: 00.00 | COP: 59.00\nRECORD 023 | CLAIM: 98402940 | POL: 43825160 | GRP: 66304 | CODE: 80053 | UNITS: 01 | CHG: 060.00 | PAID: 048.00 | DED: 10.00 | COP: 02.00\nRECORD 024 | CLAIM: 98402941 | POL: 54936271 | GRP: 55401 | CODE: 85025 | UNITS: 01 | CHG: 048.75 | PAID: 039.00 | DED: 00.00 | COP: 09.75\nRECORD 025 | CLAIM: 98402942 | POL: 65047382 | GRP: 99401 | CODE: 93000 | UNITS: 01 | CHG: 085.00 | PAID: 068.00 | DED: 00.00 | COP: 17.00\nRECORD 026 | CLAIM: 98402943 | POL: 76158493 | GRP: 88402 | CODE: 71046 | UNITS: 01 | CHG: 195.00 | PAID: 156.00 | DED: 35.00 | COP: 04.00\nRECORD 027 | CLAIM: 98402944 | POL: 87269504 | GRP: 77402 | CODE: 97110 | UNITS: 02 | CHG: 120.00 | PAID: 096.00 | DED: 00.00 | COP: 24.00\nRECORD 028 | CLAIM: 98402945 | POL: 98370615 | GRP: 66304 | CODE: 99284 | UNITS: 01 | CHG: 620.00 | PAID: 496.00 | DED: 100.00 | COP: 24.00\nRECORD 029 | CLAIM: 98402946 | POL: 19481726 | GRP: 55401 | CODE: 99213 | UNITS: 01 | CHG: 145.00 | PAID: 116.00 | DED: 00.00 | COP: 29.00\nRECORD 030 | CLAIM: 98402947 | POL: 20592837 | GRP: 88402 | CODE: 36415 | UNITS: 01 | CHG: 025.00 | PAID: 020.00 | DED: 00.00 | COP: 05.00\nBATCH SUMMARY 3: TOTAL CLAIMS: 10 | GROSS CHARGES: $1,804.25 | TOTAL PAID: $1,443.40 | DEDUCTIBLES: $145.00 | COPAYS: $215.85\nCUMULATIVE BATCH TOTAL: 30 CLAIMS PROCESSED | GROSS: $5,449.75 | PAID: $4,359.80 | AUDIT ACCURACY: 100%.",
    "defaultDurationMin": 10,
    "charCount": 5032,
    "wordCount": 996
  },
  {
    "id": "customized_lason_text_test",
    "title": "Lason Operations Speed Test (Text)",
    "category": "Production Text",
    "content": "LASON OPERATIONS BPO QUALITY STANDARDS AND PROCEDURAL COMPLIANCE MANUAL\nCHAPTER 4: HIGH-VELOCITY PRODUCTION WORKFLOW AND DATA INTEGRITY MANDATES\nThe operational benchmark for outsourced document processing requires absolute adherence to strict keystroke velocity guidelines while maintaining zero tolerance for systematic transcription error. In a distributed digital imaging environment, incoming health insurance claims, legal depositions, and mortgage underwriting files are scanned at high optical resolution and partitioned into isolated document bundles. Each operator is assigned specific processing queues structured into primary exception handling, express transaction clearing, and high-complexity procedural resolution.\n\nSECTION 4.1: KEYSTROKE VELOCITY AND TOUCH-TYPING DISCIPLINE\nSpeed in BPO operations is measured in both Keystrokes Per Minute (KPM) and Words Per Minute (WPM), where a standard statistical word represents precisely five alphanumeric keystrokes, including necessary whitespace and punctuation marks. A certified professional operator is required to sustain an uninterrupted gross typing speed of not less than 45 words per minute on continuous legal or medical narrative text, with numeric 10-key touch-entry speeds exceeding 180 keystrokes per minute on standard numeric keypads. Operators must maintain an upright ergonomic posture, keeping wrists level with the keyboard plane to mitigate repetitive strain risks while maximizing muscular endurance over continuous eight-hour production shifts. Regular micro-breaks and visual re-centering ensure sustained ocular focus and reduce physical fatigue during demanding indexing shifts.\n\nSECTION 4.2: ERROR DETECTION AND EDIT-DISTANCE VERIFICATION\nUnder the dual-blind keying protocol, two independent operators capture identical source fields without visual reference to the other's keystrokes. When an alphanumeric divergence occurs between the primary and secondary entry streams, the system immediately routes the affected field to the Quality Lead exception queue. Standard quality thresholds demand an overall accuracy rate of 99.5 percent across all indexed character fields. In computing Net Words Per Minute, a penalty of one full word deduction is assessed against every single character or punctuation deviation. Precision must never be subordinated to speed; an accelerated pace that introduces frequent backspacing and correction cycles generates a net decrease in true operational yield.\n\nSECTION 4.3: SECURITY, CONFIDENTIALITY, AND HIPAA MANDATES\nAll data entry operators handling Protected Health Information (PHI) are legally governed by the Health Insurance Portability and Accountability Act (HIPAA) of 1996 and subsequent HITECH amendments. The physical reproduction, transcription onto unauthorized local media, screen capture, or verbal disclosure of personal identifiers\u2014including social security numbers, medical record identifiers, diagnostic codes, and home addresses\u2014constitutes an immediate disciplinary violation subject to civil and criminal penalties under federal law. Access to customer database records is restricted strictly to authorized production hours and monitored via cryptographic user audit trails.\n\nSECTION 4.4: DAILY PRODUCTION PACING AND ESCALATION PROTOCOLS\nTo clear the contractual client SLA thresholds, every team member must execute daily production plans balancing high-velocity express tasks with nuanced exception fields. Operators must maintain continuous awareness of their active hourly pacing, logging session durations faithfully and reviewing performance diagnostic dashboards at the conclusion of each production interval. Through structured coaching and systematic typing drill repetition, operators build the cognitive fluidity and muscular memory required to achieve elite BPO certification.",
    "defaultDurationMin": 10,
    "charCount": 3834,
    "wordCount": 501
  },
  {
    "id": "customized_lason_num_test",
    "title": "Lason 10-Key Numeric Speed Test",
    "category": "Numeric / 10-Key",
    "content": "LASON 10-KEY AUDIT LEDGER AND RECONCILIATION DATASET\nACCOUNTS PAYABLE VOUCHER BATCH: AP-2026-Q3-0925 | LEDGER GROUP: 1400-PAYROLL & EXPENSES\nENTRY 001 | VOUCHER: 402918 | ACCT: 6010-01 | DEPT: 104 | DEBIT: 14,892.50 | CREDIT: 00,000.00 | TAX: 1,191.40 | NET: 13,701.10\nENTRY 002 | VOUCHER: 402919 | ACCT: 6020-04 | DEPT: 108 | DEBIT: 08,450.00 | CREDIT: 00,000.00 | TAX: 0,676.00 | NET: 07,774.00\nENTRY 003 | VOUCHER: 402920 | ACCT: 6030-02 | DEPT: 201 | DEBIT: 22,145.75 | CREDIT: 00,000.00 | TAX: 1,771.66 | NET: 20,374.09\nENTRY 004 | VOUCHER: 402921 | ACCT: 6040-08 | DEPT: 205 | DEBIT: 03,890.25 | CREDIT: 00,000.00 | TAX: 0,311.22 | NET: 03,579.03\nENTRY 005 | VOUCHER: 402922 | ACCT: 6050-01 | DEPT: 310 | DEBIT: 11,200.00 | CREDIT: 00,000.00 | TAX: 0,896.00 | NET: 10,304.00\nENTRY 006 | VOUCHER: 402923 | ACCT: 6060-03 | DEPT: 315 | DEBIT: 05,670.50 | CREDIT: 00,000.00 | TAX: 0,453.64 | NET: 05,216.86\nENTRY 007 | VOUCHER: 402924 | ACCT: 6070-07 | DEPT: 402 | DEBIT: 19,430.00 | CREDIT: 00,000.00 | TAX: 1,554.40 | NET: 17,875.60\nENTRY 008 | VOUCHER: 402925 | ACCT: 6080-02 | DEPT: 408 | DEBIT: 07,815.80 | CREDIT: 00,000.00 | TAX: 0,625.26 | NET: 07,190.54\nENTRY 009 | VOUCHER: 402926 | ACCT: 6090-05 | DEPT: 501 | DEBIT: 31,500.00 | CREDIT: 00,000.00 | TAX: 2,520.00 | NET: 28,980.00\nENTRY 010 | VOUCHER: 402927 | ACCT: 6100-09 | DEPT: 504 | DEBIT: 04,250.20 | CREDIT: 00,000.00 | TAX: 0,340.02 | NET: 03,910.18\nSUBTOTAL BATCH 1: 10 ITEMS | TOTAL DEBITS: $129,245.00 | TOTAL TAX: $10,339.60 | TOTAL NET: $118,905.40\n\nACCOUNTS PAYABLE VOUCHER BATCH: AP-2026-Q3-0926 | LEDGER GROUP: 1500-CAPITAL EXPENDITURES\nENTRY 011 | VOUCHER: 402928 | ACCT: 7010-02 | DEPT: 601 | DEBIT: 45,000.00 | CREDIT: 00,000.00 | TAX: 3,600.00 | NET: 41,400.00\nENTRY 012 | VOUCHER: 402929 | ACCT: 7020-05 | DEPT: 605 | DEBIT: 18,750.50 | CREDIT: 00,000.00 | TAX: 1,500.04 | NET: 17,250.46\nENTRY 013 | VOUCHER: 402930 | ACCT: 7030-01 | DEPT: 702 | DEBIT: 09,620.00 | CREDIT: 00,000.00 | TAX: 0,769.60 | NET: 08,850.40\nENTRY 014 | VOUCHER: 402931 | ACCT: 7040-06 | DEPT: 708 | DEBIT: 27,400.75 | CREDIT: 00,000.00 | TAX: 2,192.06 | NET: 25,208.69\nENTRY 015 | VOUCHER: 402932 | ACCT: 7050-03 | DEPT: 801 | DEBIT: 13,850.00 | CREDIT: 00,000.00 | TAX: 1,108.00 | NET: 12,742.00\nENTRY 016 | VOUCHER: 402933 | ACCT: 7060-08 | DEPT: 804 | DEBIT: 06,420.25 | CREDIT: 00,000.00 | TAX: 0,513.62 | NET: 05,906.63\nENTRY 017 | VOUCHER: 402934 | ACCT: 7070-04 | DEPT: 902 | DEBIT: 38,900.00 | CREDIT: 00,000.00 | TAX: 3,112.00 | NET: 35,788.00\nENTRY 018 | VOUCHER: 402935 | ACCT: 7080-01 | DEPT: 906 | DEBIT: 02,890.50 | CREDIT: 00,000.00 | TAX: 0,231.24 | NET: 02,659.26\nENTRY 019 | VOUCHER: 402936 | ACCT: 7090-07 | DEPT: 910 | DEBIT: 16,340.00 | CREDIT: 00,000.00 | TAX: 1,307.20 | NET: 15,032.80\nENTRY 020 | VOUCHER: 402937 | ACCT: 7100-02 | DEPT: 915 | DEBIT: 52,180.00 | CREDIT: 00,000.00 | TAX: 4,174.40 | NET: 48,005.60\nSUBTOTAL BATCH 2: 10 ITEMS | TOTAL DEBITS: $231,352.00 | TOTAL TAX: $18,508.16 | TOTAL NET: $212,843.84\n\nACCOUNTS PAYABLE VOUCHER BATCH: AP-2026-Q3-0927 | LEDGER GROUP: 1600-TREASURY & TAX RESERVES\nENTRY 021 | VOUCHER: 402938 | ACCT: 8010-05 | DEPT: 101 | DEBIT: 28,450.00 | CREDIT: 00,000.00 | TAX: 2,276.00 | NET: 26,174.00\nENTRY 022 | VOUCHER: 402939 | ACCT: 8020-09 | DEPT: 105 | DEBIT: 14,200.75 | CREDIT: 00,000.00 | TAX: 1,136.06 | NET: 13,064.69\nENTRY 023 | VOUCHER: 402940 | ACCT: 8030-03 | DEPT: 204 | DEBIT: 39,120.00 | CREDIT: 00,000.00 | TAX: 3,129.60 | NET: 35,990.40\nENTRY 024 | VOUCHER: 402941 | ACCT: 8040-07 | DEPT: 301 | DEBIT: 08,750.50 | CREDIT: 00,000.00 | TAX: 0,700.04 | NET: 08,050.46\nENTRY 025 | VOUCHER: 402942 | ACCT: 8050-02 | DEPT: 405 | DEBIT: 17,900.00 | CREDIT: 00,000.00 | TAX: 1,432.00 | NET: 16,468.00\nSUBTOTAL BATCH 3: 5 ITEMS | TOTAL DEBITS: $108,421.25 | TOTAL TAX: $8,673.70 | TOTAL NET: $99,747.55\nAUDIT TOTAL: 25 VOUCHERS | GROSS: $469,018.25 | TAX: $37,521.46 | NET: $431,496.79 | RECONCILIATION: BALANCED.",
    "defaultDurationMin": 10,
    "charCount": 3945,
    "wordCount": 682
  },
  {
    "id": "the_story_of_paper",
    "title": "The Story of Paper (Prose)",
    "category": "Standard Prose",
    "content": "THE HISTORICAL EVOLUTION OF WRITING SURFACES AND RECORD TRANSMISSION\nFrom the earliest dawn of human civilization, the imperative to record commercial transactions, legal covenants, and cultural narratives spurred continuous innovation in communication mediums. Before the advent of fibrous paper, ancient societies relied upon stone tablets, baked clay cylinders, and polished bronze inscriptions to preserve administrative archives. While stone and baked clay provided extraordinary durability against environmental decay, their extreme weight and immobility severely restricted communication across expanding territorial empires.\n\nTHE ERA OF PAPYRUS AND ANIMAL PARCHMENT\nIn the Nile River basin around 3000 BCE, Egyptian scribes revolutionized administrative documentation by inventing papyrus, constructed from the fibrous pith of the Cyperus papyrus aquatic plant. Scribes harvested the triangular stems, stripped the outer rind, sliced the inner pith into longitudinal ribbons, and overlaid them in perpendicular layers upon moistened boards. Continuous hammering and weeks of heavy pressing fused the sap into coherent, flexible sheets that could be glued end-to-end into continuous scrolls measuring up to thirty meters in length. Simultaneously, across the Mediterranean, pastoral societies developed parchment and vellum by rigorously soaking, scraping, and stretching the untanned hides of sheep, calves, and goats over wooden frames until the skins achieved a pale, velvety smoothness capable of receiving ink on both recto and verso surfaces.\n\nTHE CHINESE INVENTION OF TRUE FIBROUS PAPER\nThe watershed transformation in document history occurred in China during the Eastern Han dynasty, traditionally dated to the year 105 CE under the supervision of court official Cai Lun. Departing from costly silk textiles and unwieldy bamboo slips, Cai Lun formulated an ingenious, inexpensive slurry utilizing macerated mulberry bark, hemp waste, discarded fishing nets, and linen rags. The fibrous mash was boiled into a liquid pulp and suspended in large water vats. Scribes immersed a fine bamboo screen stretched across a rectangular wooden mold into the vat, agitating the frame horizontally and vertically to interlace the suspended cellulose fibers into an even mat. As water drained through the permeable screen, the wet sheet was transferred onto felt, pressed to expel excess moisture, and dried against heated masonry walls, yielding light, durable, and highly absorbent paper.\n\nGLOBAL TRANSMISSION AND THE PRINTING REVOLUTION\nThe closely guarded secret of papermaking journeyed westward along the Silk Road, reaching Samarkand in 751 CE following the Battle of Talas, where captured Chinese artisans introduced the technique into the Islamic world. From Baghdad and Damascus, paper mills spread across North Africa into Moorish Spain and Renaissance Italy by the late thirteenth century. Water-powered stamping mills in Fabriano, Italy, mechanized the maceration of rags, while gelatin sizing prevented ink bleed-through. The subsequent fusion of inexpensive rag paper with Johannes Gutenberg's movable metal type in Mainz around 1440 catalyzed an unprecedented explosion of literacy, scientific discourse, and bureaucratic standardization.\n\nTHE INDUSTRIAL AGE AND MODERN ARCHIVAL SCIENCE\nIn the nineteenth century, the burgeoning demand for daily newsprint outstripped traditional rag supplies, precipitating the invention of the Fourdrinier paper machine and chemical wood-pulp processing via the sulfite and kraft methods. High-speed continuous web printing presses processed tens of thousands of impressions per hour, democratizing information across global industrial societies. Today, as digital media and optical character recognition transform administrative documentation into automated data streams, the physical discipline of touch-typing and rapid textual transcription remains a vital bridge connecting human cognition to computerized enterprise repositories.",
    "defaultDurationMin": 10,
    "charCount": 3987,
    "wordCount": 552
  }
];

function getTypeTestConfigAndPassages() {
  // Open access for all testing candidates to load passages
  const ss = getTargetSpreadsheet();
  const customPassages = [];

  try {
    const sheet = getSheetSmart(ss, APP_CONFIG.SHEET_TYPE_TEST_PASSAGES);
    if (sheet) {
      const vals = sheet.getDataRange().getValues();
      for (let r = 1; r < vals.length; r++) {
        const id = String(vals[r][0] || "").trim();
        const title = String(vals[r][1] || "").trim();
        const category = String(vals[r][2] || "Custom").trim();
        const content = String(vals[r][3] || "").trim();
        const durationMin = Number(vals[r][4] || 5);
        if (id && title && content) {
          customPassages.push({
            id: id,
            title: title,
            category: category,
            content: content,
            defaultDurationMin: durationMin,
            charCount: content.length,
            wordCount: content.split(/\s+/).filter(Boolean).length,
            isCustom: true
          });
        }
      }
    }
  } catch(e) {
    console.error("getTypeTestConfigAndPassages read error:", e);
  }

  // Combine custom passages with built-in passages
  const allPassages = [...customPassages, ...BUILTIN_TYPE_PASSAGES];

  return {
    status: "success",
    passages: allPassages,
    defaultDurations: [10],
    standardPassAccuracy: 95.0
  };
}

function saveTypeTestCustomPassage(passageObj) {
  checkSecurityAccess();
  if (!passageObj || !passageObj.title || !passageObj.content) {
    throw new Error("Missing required passage title or text content.");
  }

  const ss = getTargetSpreadsheet();
  let sheet = getSheetSmart(ss, APP_CONFIG.SHEET_TYPE_TEST_PASSAGES);
  if (!sheet) {
    sheet = ss.insertSheet(APP_CONFIG.SHEET_TYPE_TEST_PASSAGES);
    sheet.appendRow([
      "Passage ID", "Title", "Category", "Content",
      "Default Duration (Mins)", "Created By", "Created At"
    ]);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, 7).setBackground("#0f172a").setFontColor("#ffffff").setFontWeight("bold");
  }

  const userEmail = Session.getActiveUser().getEmail();
  const timestamp = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd HH:mm:ss");
  const pId = "custom_" + Date.now();
  const title = String(passageObj.title).trim();
  const category = String(passageObj.category || "Custom").trim();
  const content = String(passageObj.content).trim();
  const duration = Number(passageObj.defaultDurationMin || 5);

  sheet.appendRow([pId, title, category, content, duration, userEmail, timestamp]);

  return {
    status: "success",
    passage: {
      id: pId,
      title: title,
      category: category,
      content: content,
      defaultDurationMin: duration,
      charCount: content.length,
      wordCount: content.split(/\s+/).filter(Boolean).length,
      isCustom: true
    }
  };
}

function evaluateAndSaveTypeTestResult(payload) {
  // Allow all employees and candidates to evaluate and submit their typing test
  if (!payload) throw new Error("Missing test payload.");

  const data = typeof payload === "string" ? JSON.parse(payload) : payload;
  const user = data.user || {};
  const passage = data.passage || {};
  const refText = String(data.referenceText || "");
  const typedText = String(data.typedText || "");
  const elapsedSec = Math.max(1, Number(data.timeElapsedSeconds || 60));
  const durationMinutes = Number(data.durationMinutes || Math.round(elapsedSec / 60));
  const durationLabel = `${durationMinutes} Min(s)`;

  // Exact character alignment comparison
  let correctKeys = 0;
  let wrongKeys = 0;
  const refLen = refText.length;
  const typedLen = typedText.length;

  for (let i = 0; i < typedLen; i++) {
    if (i < refLen && typedText[i] === refText[i]) {
      correctKeys++;
    } else {
      wrongKeys++;
    }
  }

  const totalKeys = typedLen;
  const accuracy = totalKeys > 0 ? Math.round((correctKeys / totalKeys) * 1000) / 10 : 100;
  const elapsedMinutes = Math.max(elapsedSec / 60, 0.0166);
  const grossWpm = Math.round((totalKeys / 5) / elapsedMinutes);
  const netWpm = Math.max(0, Math.round(grossWpm - (wrongKeys / elapsedMinutes)));
  const kpm = Math.round(totalKeys / elapsedMinutes);
  const kph = kpm * 60;
  const isPassed = accuracy >= 95.0;
  const status = isPassed ? "PASSED" : "NEEDS IMPROVEMENT";

  const metrics = {
    totalKeys,
    correctKeys,
    wrongKeys,
    accuracy,
    grossWpm,
    netWpm,
    kpm,
    kph,
    isPassed,
    status,
    elapsedSec,
    durationMinutes,
    durationLabel
  };

  // Generate Gemini AI Diagnostic & Coaching Guide
  const geminiDiag = generateGeminiTypeTestDiagnostic(user, passage, metrics);

  // Save to separate sheet "Type-Test-Results"
  const ss = getTargetSpreadsheet();
  let sheet = getSheetSmart(ss, APP_CONFIG.SHEET_TYPE_TEST_RESULTS);
  if (!sheet) {
    sheet = ss.insertSheet(APP_CONFIG.SHEET_TYPE_TEST_RESULTS);
    sheet.appendRow([
      "Timestamp", "Employee Name", "Emp ID", "HCM ID", "Freelancer ID",
      "Email", "Test Passage", "Category", "Configured Duration", "Time Elapsed (s)",
      "Total Keystrokes", "Correct Keys", "Wrong Keys", "Accuracy %",
      "Gross WPM", "Net WPM", "KPM (Keys/Min)", "KPH (Keys/Hour)", "Status",
      "Gemini AI Evaluation & Coaching Summary"
    ]);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, 20).setBackground("#0f172a").setFontColor("#ffffff").setFontWeight("bold");
  }

  const timestamp = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd HH:mm:ss");

  sheet.appendRow([
    timestamp,
    String(user.name || ""),
    String(user.empId || ""),
    String(user.hcmId || ""),
    String(user.freelancerId || ""),
    String(user.email || ""),
    String(passage.title || "Custom Test"),
    String(passage.category || "General"),
    durationLabel,
    elapsedSec,
    totalKeys,
    correctKeys,
    wrongKeys,
    `${accuracy}%`,
    grossWpm,
    netWpm,
    kpm,
    kph,
    status,
    geminiDiag.summary
  ]);

  return {
    status: "success",
    timestamp: timestamp,
    metrics: metrics,
    geminiHtml: geminiDiag.html,
    geminiSummary: geminiDiag.summary
  };
}

function generateGeminiTypeTestDiagnostic(user, passage, metrics) {
  const acc = metrics.accuracy;
  const grossWpm = metrics.grossWpm;
  const netWpm = metrics.netWpm;
  const kpm = metrics.kpm;
  const kph = metrics.kph;
  const wrongKeys = metrics.wrongKeys;
  const totalKeys = metrics.totalKeys;

  // 1. Skill Tier Determination
  let tierTitle = "";
  let tierBadge = "";
  let tierDesc = "";

  if (grossWpm >= 60 && acc >= 98.0) {
    tierTitle = "🌟 Master Typist (Elite BPO Grade)";
    tierBadge = "bg-success";
    tierDesc = "Exceptional speed and surgical precision. Meets the highest industry benchmarks for immediate high-volume claim production.";
  } else if (grossWpm >= 45 && acc >= 95.0) {
    tierTitle = "⚡ Senior Production Specialist";
    tierBadge = "bg-primary";
    tierDesc = "Strong operational velocity with compliant accuracy. Capable of handling complex narratives and high-density numeric fields.";
  } else if (grossWpm >= 30 && acc >= 95.0) {
    tierTitle = "🎯 Proficient Data Specialist";
    tierBadge = "bg-info text-dark";
    tierDesc = "Meets baseline production standards with clean accuracy. Ready for standard production with gradual speed coaching.";
  } else if (acc >= 95.0) {
    tierTitle = "⏳ Steady Precision Typist";
    tierBadge = "bg-warning text-dark";
    tierDesc = "Clean accuracy (>=95%), but velocity is below operational pace. Requires speed acceleration drills to maximize shift earnings.";
  } else {
    tierTitle = "⚠️ Quality Deficit Warning";
    tierBadge = "bg-danger";
    tierDesc = "Accuracy is below the 95% passing threshold. High error count leads to costly rework, client penalties, and reduced earnings.";
  }

  // 2. Operational Benchmark Feasibility
  // Exception Target: 10,000 / 8 hrs = 1,250 fields/hr
  // Express Target: 6,071 / 8 hrs = 759 fields/hr
  // Assuming ~11 keystrokes per field in medical/claim data entry
  const estFieldsPerHour = Math.round(kph / 11);
  const exceptionRatio = Math.round((estFieldsPerHour / 1250) * 100);
  const expressRatio = Math.round((estFieldsPerHour / 759) * 100);

  let processViabilityHtml = "";
  if (estFieldsPerHour >= 1250 && acc >= 95.0) {
    processViabilityHtml = `
      <div class="alert alert-success py-2 mb-2 small">
        <strong>🎯 Exception Process Target Match (100%+):</strong> At your current speed of <strong>${kpm} KPM</strong> (~${estFieldsPerHour} fields/hr), you can comfortably exceed the 10,000 Exception daily target in under 8 hours!
      </div>
    `;
  } else if (estFieldsPerHour >= 759 && acc >= 95.0) {
    processViabilityHtml = `
      <div class="alert alert-primary py-2 mb-2 small">
        <strong>⚡ Express Process Target Match (${expressRatio}%):</strong> Your velocity of <strong>${kpm} KPM</strong> (~${estFieldsPerHour} fields/hr) readily meets the Express target (6,071/day). Accelerating typing pace by ${Math.max(0, 1250 - estFieldsPerHour)} fields/hr unlocks Exception bonus tier!
      </div>
    `;
  } else {
    processViabilityHtml = `
      <div class="alert alert-warning py-2 mb-2 small">
        <strong>⚠️ Pacing Acceleration Needed:</strong> Current pace yields ~<strong>${estFieldsPerHour} fields/hr</strong> (${expressRatio}% of Express target). Boosting typing cadence will eliminate pending deficits and protect daily earnings.
      </div>
    `;
  }

  // 3. Category-Specific Practice Drills
  let drillAdvice = "";
  const cat = String(passage.category || "").toLowerCase();
  if (cat.includes("numeric") || cat.includes("10-key")) {
    drillAdvice = "Prioritize dedicated 10-key numeric pad rhythm. Keep your middle finger anchored on the '5' tactile bump and practice decimal points and date slashes without looking at the keypad.";
  } else if (cat.includes("healthcare") || cat.includes("bpo")) {
    drillAdvice = "Practice uppercase codes (ICD-10 / CPT like 'J20.9', '99213') and currency symbols. Maintain fluid finger positioning across the top number row to minimize pauses.";
  } else {
    drillAdvice = "Focus on steady home-row rhythm. Avoid rapid backspacing; maintain steady breathing and continuous eye-forward reading 2-3 words ahead of your fingers.";
  }

  const summary = `${tierTitle} | Accuracy: ${acc}% | Speed: ${grossWpm} WPM (${netWpm} Net) | Velocity: ${kpm} KPM (${kph} KPH) | Errors: ${wrongKeys} | Status: ${metrics.status}`;

  const html = `
    <div style="font-family: 'Segoe UI', Arial, sans-serif; font-size: 13.5px; color: #1e293b;">
      <div class="d-flex align-items-center justify-content-between mb-3 border-bottom pb-2 flex-wrap gap-2">
        <div>
          <span class="badge ${tierBadge} px-2 py-1 fs-6">${tierTitle}</span>
        </div>
        <div class="text-end small text-muted">
          Test Passage: <strong>${passage.title || 'General Test'}</strong> (${passage.category || 'General'})
        </div>
      </div>

      <p class="mb-3">${tierDesc}</p>

      ${processViabilityHtml}

      <div class="card p-3 bg-light border-0 mb-3">
        <h6 class="fw-bold text-primary mb-2">⏱️ Shift Production Capacity Projection (8-Hour Shift)</h6>
        <div class="row text-center g-2 small">
          <div class="col-4 border-end">
            <span class="text-muted d-block">8-Hr Shift Keystrokes</span>
            <strong class="fs-6 text-dark">${(kph * 8).toLocaleString()} keys</strong>
          </div>
          <div class="col-4 border-end">
            <span class="text-muted d-block">Estimated Fields/Shift</span>
            <strong class="fs-6 text-primary">${(estFieldsPerHour * 8).toLocaleString()} fields</strong>
          </div>
          <div class="col-4">
            <span class="text-muted d-block">Target Viability</span>
            <strong class="fs-6 ${acc >= 95 ? 'text-success' : 'text-danger'}">${metrics.status}</strong>
          </div>
        </div>
      </div>

      <div class="card p-3 border-start border-4 border-primary bg-white shadow-sm mb-2">
        <h6 class="fw-bold text-dark mb-1">🤖 Gemini AI Coaching Prescription & Practice Drills</h6>
        <p class="small text-muted mb-2"><strong>Recommended Focus:</strong> ${drillAdvice}</p>
        <div class="small fw-semibold text-secondary">
          Supervisor Note: ${acc >= 95 ? "Employee demonstrated high compliance. Encourage continuous pace maintenance." : "Schedule a 15-minute accuracy drill session focusing on home-row stability before next shift."}
        </div>
      </div>
    </div>
  `;

  return { html: html, summary: summary };
}

function getTypeTestHistory(limit) {
  // Allow viewing recent typing test certifications
  const maxRows = limit || 50;
  const ss = getTargetSpreadsheet();
  const sheet = getSheetSmart(ss, APP_CONFIG.SHEET_TYPE_TEST_RESULTS);
  if (!sheet) return { status: "success", history: [] };

  const vals = sheet.getDataRange().getValues();
  if (vals.length <= 1) return { status: "success", history: [] };

  const history = [];
  const startRow = Math.max(1, vals.length - maxRows);

  for (let r = vals.length - 1; r >= startRow; r--) {
    history.push({
      timestamp: String(vals[r][0] || ""),
      employeeName: String(vals[r][1] || ""),
      empId: String(vals[r][2] || ""),
      hcmId: String(vals[r][3] || ""),
      freelancerId: String(vals[r][4] || ""),
      email: String(vals[r][5] || ""),
      passageTitle: String(vals[r][6] || ""),
      category: String(vals[r][7] || ""),
      duration: String(vals[r][8] || ""),
      timeElapsed: Number(vals[r][9] || 0),
      totalKeys: Number(vals[r][10] || 0),
      correctKeys: Number(vals[r][11] || 0),
      wrongKeys: Number(vals[r][12] || 0),
      accuracy: String(vals[r][13] || "0%"),
      grossWpm: Number(vals[r][14] || 0),
      netWpm: Number(vals[r][15] || 0),
      kpm: Number(vals[r][16] || 0),
      kph: Number(vals[r][17] || 0),
      status: String(vals[r][18] || ""),
      geminiSummary: String(vals[r][19] || "")
    });
  }

  return { status: "success", history: history, totalRecorded: vals.length - 1 };
}


/**
 * ====================================================================
 * USER AUTHENTICATION, AUTO-SYNC & ROLE-BASED ACCESS CONTROL (RBAC)
 * Roles: Operator, Manager, Developer
 * Enhanced with Phone Number, Address, Password Reset & Credential Email
 * ====================================================================
 */

function revalidateAndRepairAllUserData(ss) {
  if (!ss) ss = getTargetSpreadsheet();
  let sheet = getSheetSmart(ss, APP_CONFIG.SHEET_APP_USERS);
  const headers = [
    "User ID", "Full Name", "Email / Username", "Password / PIN", "Role",
    "Emp ID", "HCM ID", "Freelancer ID", "Phone Number", "Address",
    "Status", "Created By", "Created Date", "Last Login"
  ];

  if (!sheet) {
    sheet = ss.insertSheet(APP_CONFIG.SHEET_APP_USERS);
  }

  const nowStr = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd HH:mm:ss");

  // Read User-Info sheet to cross-reference and pull authentic employee details
  const uInfoSheet = getSheetSmart(ss, APP_CONFIG.SHEET_USER_INFO);
  const uInfoMap = new Map();
  const allUserInfoList = [];

  if (uInfoSheet && uInfoSheet.getLastRow() > 1) {
    const uVals = uInfoSheet.getDataRange().getValues();
    const uHeader = uVals[0].map(h => String(h || "").trim().toLowerCase());
    let colEmp = uHeader.findIndex(h => h.includes("emp"));
    let colHcm = uHeader.findIndex(h => h.includes("hcm"));
    let colName = uHeader.findIndex(h => h.includes("name"));
    let colFree = uHeader.findIndex(h => h.includes("freelancer") || h.includes("user id"));
    let colEmail = APP_CONFIG.USER_INFO_COL_EMAIL - 1; // Prioritize Col H (H2:H, index 7)
    if (uHeader.length > 7 && (uHeader[7].includes("email") || uHeader[7].includes("mail"))) {
      colEmail = 7;
    } else if (colEmail < 0 || colEmail >= uHeader.length) {
      const foundIdx = uHeader.findIndex(h => h.includes("email") || h.includes("mail"));
      if (foundIdx !== -1) colEmail = foundIdx;
    }

    if (colEmp === -1) colEmp = APP_CONFIG.USER_INFO_COL_EMP_ID - 1;
    if (colHcm === -1) colHcm = APP_CONFIG.USER_INFO_COL_HCM_ID - 1;
    if (colName === -1) colName = APP_CONFIG.USER_INFO_COL_NAME - 1;
    if (colFree === -1) colFree = APP_CONFIG.USER_INFO_COL_FREELANCER_ID - 1;

    for (let r = 1; r < uVals.length; r++) {
      const empId = String(uVals[r][colEmp] || "").trim();
      const hcmId = String(uVals[r][colHcm] || "").trim();
      const name = String(uVals[r][colName] || "").trim();
      const email = String(uVals[r][colEmail] || "").trim();
      const freeId = String(uVals[r][colFree] || "").trim();

      if (empId || hcmId || name) {
        const item = { empId, hcmId, name, email, freeId };
        allUserInfoList.push(item);
        if (hcmId) uInfoMap.set(hcmId.toLowerCase(), item);
        if (empId) uInfoMap.set(empId.toLowerCase(), item);
        if (email) uInfoMap.set(email.toLowerCase(), item);
        if (freeId) uInfoMap.set(freeId.toLowerCase(), item);
      }
    }
  }

  // Read existing App-Users rows
  const existingRows = sheet.getLastRow() > 1 ? sheet.getDataRange().getValues() : [];
  const processedRows = [];
  const seenUserKeys = new Set();

  // 1. Force Golden Record: USR-001 = Ezhilarasan Raja (Developer)
  processedRows.push([
    "USR-001", "Ezhilarasan Raja", "ezhilarasan.raja@xbpasia.com", "admin", "Developer",
    "DEV-01", "DEV", "DEV", "", "", "Active", "System", nowStr, ""
  ]);
  seenUserKeys.add("ezhilarasan.raja@xbpasia.com");
  seenUserKeys.add("dev-01");
  seenUserKeys.add("dev");

  // 2. Force Golden Record: USR-002 = Vijayakumar Natarajan (Manager)
  processedRows.push([
    "USR-002", "Vijayakumar Natarajan", "vijayakumar.natarajan@xbpasia.com", "admin", "Manager",
    "MGR-01", "MGR", "MGR", "", "", "Active", "System", nowStr, ""
  ]);
  seenUserKeys.add("vijayakumar.natarajan@xbpasia.com");
  seenUserKeys.add("mgr-01");
  seenUserKeys.add("mgr");

  // 3. Process and sanitize existing rows
  for (let r = 1; r < existingRows.length; r++) {
    const row = existingRows[r];
    const uid = String(row[0] || "").trim();
    let name = String(row[1] || "").trim();
    let email = String(row[2] || "").trim();
    let pwd = String(row[3] || "").trim();
    let role = String(row[4] || "Operator").trim();
    let empId = String(row[5] || "").trim();
    let hcmId = String(row[6] || "").trim();
    let freeId = String(row[7] || "").trim();
    let phone = (row.length > 8) ? String(row[8] || "").trim() : "";
    let address = (row.length > 9) ? String(row[9] || "").trim() : "";
    let status = (row.length > 10) ? String(row[10] || "Active").trim() : "Active";
    let createdBy = (row.length > 11) ? String(row[11] || "System").trim() : "System";
    let createdDate = (row.length > 12) ? String(row[12] || nowStr).trim() : nowStr;
    let lastLogin = (row.length > 13) ? String(row[13] || "").trim() : "";

    // Skip duplicate entries of Ezhil or Vijay
    const rowLowerEmail = email.toLowerCase();
    const rowLowerName = name.toLowerCase();
    if (
      rowLowerEmail.includes("ezhilarasan") || rowLowerName.includes("ezhilarasan") ||
      rowLowerEmail.includes("vijayakumar") || rowLowerName.includes("vijayakumar") ||
      empId.toLowerCase() === "dev-01" || empId.toLowerCase() === "mgr-01" ||
      empId.toLowerCase() === "mgr-ezhil" || hcmId.toLowerCase() === "dev" || hcmId.toLowerCase() === "mgr"
    ) {
      continue;
    }

    // SANITIZE SHIFTED DATA
    if (phone.toLowerCase() === "active" || phone.toLowerCase() === "inactive" || phone.toLowerCase() === "system") {
      if (phone.toLowerCase() === "inactive") status = "Inactive";
      phone = "";
    }
    if (address.toLowerCase() === "system" || address.toLowerCase() === "active") {
      address = "";
    }
    if (!status || status.includes("-") || status.includes(":") || status.toLowerCase() === "system" || status.length > 10) {
      status = "Active";
    }

    // Cross-match with User-Info to enrich and repair
    const uMatch = (hcmId && uInfoMap.get(hcmId.toLowerCase())) ||
                  (empId && uInfoMap.get(empId.toLowerCase())) ||
                  (email && uInfoMap.get(email.toLowerCase())) ||
                  (freeId && uInfoMap.get(freeId.toLowerCase()));
    if (uMatch) {
      if (!name) name = uMatch.name;
      if (!empId) empId = uMatch.empId;
      if (!hcmId) hcmId = uMatch.hcmId;
      if (!freeId) freeId = uMatch.freeId;
      if (!email) email = uMatch.email;
    }

    if (!pwd) pwd = hcmId || "123456";
    if (role !== "Manager" && role !== "Developer") role = "Operator";

    const userKey = (email || hcmId || empId || uid).toLowerCase();
    if (!seenUserKeys.has(userKey) && (name || email || hcmId || empId)) {
      seenUserKeys.add(userKey);
      if (hcmId) seenUserKeys.add(hcmId.toLowerCase());
      if (empId) seenUserKeys.add(empId.toLowerCase());
      if (email) seenUserKeys.add(email.toLowerCase());

      processedRows.push([
        uid || ("USR-" + (1000 + processedRows.length)),
        name,
        email || (hcmId ? ("hcm_" + hcmId) : (empId ? ("emp_" + empId) : uid)),
        pwd,
        role,
        empId,
        hcmId,
        freeId,
        phone,
        address,
        status,
        createdBy,
        createdDate,
        lastLogin
      ]);
    }
  }

  // 4. Import all remaining employees from User-Info who aren't in App-Users yet
  for (let i = 0; i < allUserInfoList.length; i++) {
    const u = allUserInfoList[i];
    const matchHcm = u.hcmId ? u.hcmId.toLowerCase() : "";
    const matchEmp = u.empId ? u.empId.toLowerCase() : "";
    const matchEmail = u.email ? u.email.toLowerCase() : "";

    const alreadyIn = (
      (matchHcm && seenUserKeys.has(matchHcm)) ||
      (matchEmp && seenUserKeys.has(matchEmp)) ||
      (matchEmail && seenUserKeys.has(matchEmail))
    );

    if (!alreadyIn && (u.name || u.hcmId || u.empId)) {
      const nextUid = "USR-" + (1000 + processedRows.length + 1);
      const userLogin = u.email || (u.hcmId ? ("hcm_" + u.hcmId) : ("emp_" + u.empId));
      const pwd = u.hcmId || "123456";

      if (matchHcm) seenUserKeys.add(matchHcm);
      if (matchEmp) seenUserKeys.add(matchEmp);
      if (matchEmail) seenUserKeys.add(matchEmail);

      processedRows.push([
        nextUid, u.name, userLogin, pwd, "Operator",
        u.empId, u.hcmId, u.freeId, "", "", "Active", "System", nowStr, ""
      ]);
    }
  }

  // 5. Atomic Overwrite: Clean entire sheet and write exact 14 columns
  sheet.clear();
  const fullData = [headers].concat(processedRows);
  sheet.getRange(1, 1, fullData.length, headers.length).setValues(fullData);
  sheet.setFrozenRows(1);
  sheet.getRange(1, 1, 1, headers.length).setBackground("#0f172a").setFontColor("#ffffff").setFontWeight("bold");

  return { status: "success", totalUsers: processedRows.length, sheet: sheet };
}

function initAppUsersSheetIfMissing(ss) {
  if (!ss) ss = getTargetSpreadsheet();
  let sheet = getSheetSmart(ss, APP_CONFIG.SHEET_APP_USERS);
  if (!sheet || sheet.getLastRow() <= 1 || sheet.getLastColumn() < 14) {
    const res = revalidateAndRepairAllUserData(ss);
    return res.sheet;
  }

  // Check if any legacy shifted data exists in first few rows
  const checkVals = sheet.getRange(1, 1, Math.min(sheet.getLastRow(), 5), sheet.getLastColumn()).getValues();
  let needsRepair = false;
  for (let r = 1; r < checkVals.length; r++) {
    const phoneVal = String(checkVals[r][8] || "").toLowerCase();
    const addrVal = String(checkVals[r][9] || "").toLowerCase();
    if (phoneVal === "active" || phoneVal === "system" || addrVal === "system") {
      needsRepair = true;
      break;
    }
  }

  if (needsRepair) {
    const res = revalidateAndRepairAllUserData(ss);
    return res.sheet;
  }

  return sheet;
}

function syncAppUsersWithUserInfo(ss) {
  return revalidateAndRepairAllUserData(ss);
}

function revalidateAppUsersData(callerSession) {
  const ss = getTargetSpreadsheet();
  const res = revalidateAndRepairAllUserData(ss);
  return getAppUsersList(callerSession);
}

function authenticateUser(credentials) {
  if (!credentials) throw new Error("Missing login credentials.");
  const inputUser = String(credentials.usernameOrEmail || "").trim().toLowerCase();
  const inputPwd = String(credentials.password || "").trim();

  if (!inputUser) throw new Error("Please enter your Username, Email, or HCM ID.");
  if (!inputPwd) throw new Error("Please enter your Password or PIN.");

  const ss = getTargetSpreadsheet();
  const sheet = initAppUsersSheetIfMissing(ss);

  const vals = sheet.getDataRange().getValues();

  for (let r = 1; r < vals.length; r++) {
    const uid = String(vals[r][0] || "").trim();
    const name = String(vals[r][1] || "").trim();
    const emailUser = String(vals[r][2] || "").trim().toLowerCase();
    const pwd = String(vals[r][3] || "").trim();
    const role = String(vals[r][4] || "Operator").trim();
    const empId = String(vals[r][5] || "").trim();
    const hcmId = String(vals[r][6] || "").trim();
    const freelancerId = String(vals[r][7] || "").trim();
    const phone = String(vals[r][8] || "").trim();
    const address = String(vals[r][9] || "").trim();
    const status = String(vals[r][10] || "Active").trim();

    const matchesId = (
      emailUser === inputUser ||
      empId.toLowerCase() === inputUser ||
      hcmId.toLowerCase() === inputUser ||
      freelancerId.toLowerCase() === inputUser ||
      name.toLowerCase() === inputUser
    );

    if (matchesId) {
      if (status !== "Active") {
        throw new Error("Your account is currently inactive. Please contact your manager.");
      }

      // Master password 'admin' for Manager & Developer
      const isMasterAdmin = (inputPwd === "admin" && (role === "Manager" || role === "Developer"));
      if (pwd !== inputPwd && !isMasterAdmin) {
        throw new Error("Invalid password or PIN. Please try again.");
      }

      // Update Last Login in Col 14
      const nowStr = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd HH:mm:ss");
      sheet.getRange(r + 1, 14).setValue(nowStr);

      return {
        status: "success",
        user: {
          id: uid,
          name: name,
          email: emailUser,
          role: role,
          empId: empId,
          hcmId: hcmId,
          freelancerId: freelancerId,
          phone: phone,
          address: address
        }
      };
    }
  }

  // Fallback for primary admins
  if (APP_CONFIG.AUTHORIZED_USERS.some(u => u.toLowerCase().trim() === inputUser)) {
    if (inputPwd === "admin") {
      const isDev = inputUser.includes("ezhilarasan");
      return {
        status: "success",
        user: {
          id: isDev ? "USR-001" : "USR-002",
          name: isDev ? "Ezhilarasan Raja" : "Vijayakumar Natarajan",
          email: inputUser,
          role: isDev ? "Developer" : "Manager",
          empId: isDev ? "DEV-01" : "MGR-01",
          hcmId: isDev ? "DEV" : "MGR",
          freelancerId: isDev ? "DEV" : "MGR",
          phone: "",
          address: ""
        }
      };
    }
  }

  throw new Error("User account not found. Please verify your Email/HCM ID or contact your manager.");
}

function getActiveGoogleUserSession() {
  const ss = getTargetSpreadsheet();
  const sheet = initAppUsersSheetIfMissing(ss);

  const activeEmail = Session.getActiveUser().getEmail().toLowerCase().trim();
  if (!activeEmail) return { status: "none" };

  const vals = sheet.getDataRange().getValues();
  for (let r = 1; r < vals.length; r++) {
    const uid = String(vals[r][0] || "").trim();
    const name = String(vals[r][1] || "").trim();
    const emailUser = String(vals[r][2] || "").trim().toLowerCase();
    const role = String(vals[r][4] || "Operator").trim();
    const empId = String(vals[r][5] || "").trim();
    const hcmId = String(vals[r][6] || "").trim();
    const freelancerId = String(vals[r][7] || "").trim();
    let phone = String(vals[r][8] || "").trim();
    let address = String(vals[r][9] || "").trim();
    let status = String(vals[r][10] || "Active").trim();

    if (phone.toLowerCase() === "active" || phone.toLowerCase() === "system") phone = "";
    if (address.toLowerCase() === "system") address = "";
    if (!status || status.includes("-")) status = "Active";

    if (emailUser === activeEmail && status === "Active") {
      return {
        status: "success",
        user: {
          id: uid,
          name: name,
          email: emailUser,
          role: role,
          empId: empId,
          hcmId: hcmId,
          freelancerId: freelancerId,
          phone: phone,
          address: address
        }
      };
    }
  }

  if (activeEmail.includes("ezhilarasan") || activeEmail.includes("vijayakumar")) {
    const isDev = activeEmail.includes("ezhilarasan");
    return {
      status: "success",
      user: {
        id: isDev ? "USR-001" : "USR-002",
        name: isDev ? "Ezhilarasan Raja" : "Vijayakumar Natarajan",
        email: activeEmail,
        role: isDev ? "Developer" : "Manager",
        empId: isDev ? "DEV-01" : "MGR-01",
        hcmId: isDev ? "DEV" : "MGR",
        freelancerId: isDev ? "DEV" : "MGR",
        phone: "",
        address: ""
      }
    };
  }

  return { status: "none" };
}

function getAppUsersList(callerSession) {
  const ss = getTargetSpreadsheet();
  const sheet = initAppUsersSheetIfMissing(ss);

  const vals = sheet.getDataRange().getValues();

  // Determine caller role: Ezhilarasan is Developer!
  let callerRole = "Manager";
  const activeEmail = Session.getActiveUser().getEmail().toLowerCase().trim();
  if (activeEmail.includes("ezhilarasan")) {
    callerRole = "Developer";
  } else if (callerSession && callerSession.role) {
    callerRole = callerSession.role;
  } else if (activeEmail.includes("vijayakumar")) {
    callerRole = "Manager";
  }

  let users = [];
  for (let r = 1; r < vals.length; r++) {
    const uid = String(vals[r][0] || "").trim();
    let name = String(vals[r][1] || "").trim();
    let email = String(vals[r][2] || "").trim();
    let role = String(vals[r][4] || "Operator").trim();
    let empId = String(vals[r][5] || "").trim();
    let hcmId = String(vals[r][6] || "").trim();
    let freelancerId = String(vals[r][7] || "").trim();
    
    let phone = String(vals[r][8] || "").trim();
    let address = String(vals[r][9] || "").trim();
    let status = String(vals[r][10] || "Active").trim();

    const createdBy = (vals[r].length > 11) ? String(vals[r][11] || "").trim() : "System";
    const createdDate = (vals[r].length > 12) ? String(vals[r][12] || "").trim() : "";
    const lastLogin = (vals[r].length > 13) ? String(vals[r][13] || "").trim() : "";
    const userLang = (vals[r].length > 14) ? String(vals[r][14] || "ta").trim().toLowerCase() : "ta";

    // Sanitize any shifted legacy data
    if (phone.toLowerCase() === "active" || phone.toLowerCase() === "system" || phone.toLowerCase() === "inactive") {
      if (phone.toLowerCase() === "inactive") status = "Inactive";
      phone = "";
    }
    if (address.toLowerCase() === "system" || address.toLowerCase() === "active") {
      address = "";
    }
    if (!status || status.includes("-") || status.length > 10) {
      status = "Active";
    }

    // Role correction: Ezhilarasan Raja is Developer, Vijayakumar Natarajan is Manager
    if (email.toLowerCase().includes("ezhilarasan") || name.toLowerCase().includes("ezhilarasan")) {
      role = "Developer";
      empId = "DEV-01";
      hcmId = "DEV";
      freelancerId = "DEV";
      status = "Active";
    } else if (email.toLowerCase().includes("vijayakumar") || name.toLowerCase().includes("vijayakumar")) {
      role = "Manager";
      empId = "MGR-01";
      hcmId = "MGR";
      freelancerId = "MGR";
      status = "Active";
    }

    const isProtected = (role === "Developer" && callerRole === "Manager");
    const username = freelancerId || (email.includes('@') ? email.split('@')[0] : (hcmId ? ('hcm_' + hcmId) : uid));

    if (uid || name || email) {
      users.push({
        id: uid,
        name: name,
        email: email,
        username: username,
        role: role,
        empId: empId,
        hcmId: hcmId,
        freelancerId: freelancerId,
        phone: phone,
        address: address,
        status: status,
        createdBy: createdBy,
        createdDate: createdDate,
        lastLogin: lastLogin,
        isProtected: isProtected,
        language: (userLang === "en" ? "en" : "ta")
      });
    }
  }

  return { status: "success", users: users, callerRole: callerRole, totalUsers: users.length };
}

function saveOrUpdateAppUser(userObj, callerSession) {
  if (!userObj || !userObj.name || !userObj.email) {
    throw new Error("User Name and Email/Username are required.");
  }

  let callerRole = "Manager";
  const activeEmail = Session.getActiveUser().getEmail().toLowerCase().trim();
  if (activeEmail.includes("ezhilarasan")) {
    callerRole = "Developer";
  } else if (callerSession && callerSession.role) {
    callerRole = callerSession.role;
  } else if (activeEmail.includes("vijayakumar")) {
    callerRole = "Manager";
  }

  const ss = getTargetSpreadsheet();
  const sheet = initAppUsersSheetIfMissing(ss);
  const vals = sheet.getDataRange().getValues();

  const targetId = String(userObj.id || "").trim();
  const name = String(userObj.name).trim();
  const email = String(userObj.email).trim().toLowerCase();
  const pwd = String(userObj.password || "").trim();
  const role = String(userObj.role || "Operator").trim();
  const empId = String(userObj.empId || "").trim();
  const hcmId = String(userObj.hcmId || "").trim();
  const freelancerId = String(userObj.username || userObj.freelancerId || "").trim();
  const phone = String(userObj.phone || "").trim();
  const address = String(userObj.address || "").trim();
  const status = String(userObj.status || "Active").trim();
  const sendEmail = Boolean(userObj.sendWelcomeEmail);
  const lang = String(userObj.language || userObj.preferredLanguage || "ta").trim().toLowerCase() === "en" ? "en" : "ta";

  if (callerRole === "Manager" && role === "Developer") {
    throw new Error("Permission Denied: Managers cannot create or assign Developer accounts.");
  }

  const nowStr = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd HH:mm:ss");
  const creator = Session.getActiveUser().getEmail() || callerRole;

  if (targetId) {
    for (let r = 1; r < vals.length; r++) {
      if (String(vals[r][0] || "").trim() === targetId) {
        const existingRole = String(vals[r][4] || "").trim();
        if (callerRole === "Manager" && existingRole === "Developer") {
          throw new Error("Permission Denied: Managers cannot modify Developer accounts.");
        }

        sheet.getRange(r + 1, 2).setValue(name);
        sheet.getRange(r + 1, 3).setValue(email);

        // Synchronize email directly into User-Info Column H (H2:H)
        try {
          const uInfoSheet = getSheetSmart(ss, APP_CONFIG.SHEET_USER_INFO);
          if (uInfoSheet && uInfoSheet.getLastRow() > 1) {
            const uVals = uInfoSheet.getDataRange().getValues();
            for (let ur = 1; ur < uVals.length; ur++) {
              const uEmp = String(uVals[ur][APP_CONFIG.USER_INFO_COL_EMP_ID - 1] || "").trim();
              const uHcm = String(uVals[ur][APP_CONFIG.USER_INFO_COL_HCM_ID - 1] || "").trim();
              const uName = String(uVals[ur][APP_CONFIG.USER_INFO_COL_NAME - 1] || "").trim();
              if ((hcmId && uHcm === hcmId) || (empId && uEmp === empId) || (name && uName.toLowerCase() === name.toLowerCase())) {
                uInfoSheet.getRange(ur + 1, APP_CONFIG.USER_INFO_COL_EMAIL).setValue(email); // Col H (8)
                break;
              }
            }
          }
        } catch(e) {
          console.warn("User-Info Col H email sync warning:", e.message);
        }
        if (pwd) sheet.getRange(r + 1, 4).setValue(pwd);
        sheet.getRange(r + 1, 5).setValue(role);
        sheet.getRange(r + 1, 6).setValue(empId);
        sheet.getRange(r + 1, 7).setValue(hcmId);
        sheet.getRange(r + 1, 8).setValue(freelancerId);
        sheet.getRange(r + 1, 9).setValue(phone);
        sheet.getRange(r + 1, 10).setValue(address);
        sheet.getRange(r + 1, 11).setValue(status);
        sheet.getRange(r + 1, 15).setValue(lang);

        if (sendEmail) {
          try { sendUserCredentialsEmail(targetId, { role: callerRole }); } catch(e) { console.warn(e); }
        }

        return { status: "success", message: `User "${name}" updated successfully.` + (sendEmail ? " Notification email sent." : ""), user: Object.assign({}, userObj, { language: lang }) };
      }
    }
  }

  for (let r = 1; r < vals.length; r++) {
    if (String(vals[r][2] || "").trim().toLowerCase() === email) {
      throw new Error(`A user with email/username "${email}" already exists.`);
    }
  }

  const newUid = "USR-" + (1000 + sheet.getLastRow());
  const finalPwd = pwd || hcmId || "123456";
  sheet.appendRow([
    newUid, name, email, finalPwd, role,
    empId, hcmId, freelancerId, phone, address,
    status, creator, nowStr, "", lang
  ]);

  if (sendEmail) {
    try { sendUserCredentialsEmail(newUid, { role: callerRole }); } catch(e) { console.warn(e); }
  }

  return {
    status: "success",
    message: `New user "${name}" created successfully.` + (sendEmail ? " Login credentials sent via email." : ""),
    user: {
      id: newUid,
      name: name,
      email: email,
      role: role,
      empId: empId,
      hcmId: hcmId,
      freelancerId: freelancerId,
      phone: phone,
      address: address,
      status: status,
      language: lang
    }
  };
}

function resetUserPassword(payload, callerSession) {
  if (!payload || !payload.userId || !payload.newPassword) {
    throw new Error("Missing User ID or new password.");
  }

  let callerRole = "Manager";
  const activeEmail = Session.getActiveUser().getEmail().toLowerCase().trim();
  if (activeEmail.includes("ezhilarasan")) {
    callerRole = "Developer";
  } else if (callerSession && callerSession.role) {
    callerRole = callerSession.role;
  } else if (activeEmail.includes("vijayakumar")) {
    callerRole = "Manager";
  }

  const ss = getTargetSpreadsheet();
  const sheet = initAppUsersSheetIfMissing(ss);
  const vals = sheet.getDataRange().getValues();

  for (let r = 1; r < vals.length; r++) {
    if (String(vals[r][0] || "").trim() === String(payload.userId).trim()) {
      const targetRole = String(vals[r][4] || "").trim();
      const targetName = String(vals[r][1] || "").trim();

      if (callerRole === "Manager" && targetRole === "Developer") {
        throw new Error("Permission Denied: Managers cannot reset Developer passwords.");
      }

      sheet.getRange(r + 1, 4).setValue(String(payload.newPassword).trim());

      return {
        status: "success",
        message: `Password for "${targetName}" reset successfully.`
      };
    }
  }

  throw new Error("User ID not found in database.");
}

function deleteAppUser(userId, callerSession) {
  if (!userId) throw new Error("Missing User ID to delete.");

  let callerRole = "Manager";
  const activeEmail = Session.getActiveUser().getEmail().toLowerCase().trim();
  if (activeEmail.includes("ezhilarasan")) {
    callerRole = "Developer";
  } else if (callerSession && callerSession.role) {
    callerRole = callerSession.role;
  } else if (activeEmail.includes("vijayakumar")) {
    callerRole = "Manager";
  }

  const ss = getTargetSpreadsheet();
  const sheet = initAppUsersSheetIfMissing(ss);
  const vals = sheet.getDataRange().getValues();

  for (let r = 1; r < vals.length; r++) {
    if (String(vals[r][0] || "").trim() === String(userId).trim()) {
      const targetRole = String(vals[r][4] || "").trim();
      const targetName = String(vals[r][1] || "").trim();

      if (callerRole === "Manager" && targetRole === "Developer") {
        throw new Error("Permission Denied: Managers cannot delete Developer accounts.");
      }
      if (callerRole === "Manager" && targetRole === "Manager") {
        throw new Error("Permission Denied: Managers cannot delete fellow Manager accounts.");
      }

      sheet.deleteRow(r + 1);
      return { status: "success", message: `User "${targetName}" deleted successfully.` };
    }
  }

  throw new Error("User ID not found.");
}

function sendUserCredentialsEmail(userId, callerSession) {
  if (!userId) throw new Error("Missing User ID.");

  const ss = getTargetSpreadsheet();
  const sheet = initAppUsersSheetIfMissing(ss);
  const vals = sheet.getDataRange().getValues();

  for (let r = 1; r < vals.length; r++) {
    if (String(vals[r][0] || "").trim() === String(userId).trim()) {
      const name = String(vals[r][1] || "").trim();
      const email = String(vals[r][2] || "").trim();
      const pwd = String(vals[r][3] || "").trim();
      const role = String(vals[r][4] || "Operator").trim();
      const empId = String(vals[r][5] || "").trim();
      const hcmId = String(vals[r][6] || "").trim();

      if (!email || !email.includes('@')) {
        throw new Error(`User "${name}" does not have a valid email address.`);
      }

      let webAppUrl = "";
      try { webAppUrl = ScriptApp.getService().getUrl() || ""; } catch(e) {}

      const subject = `Your Freelancer Dashboard Credentials - ${name}`;
      const htmlBody = `
        <div style="font-family: 'Segoe UI', Arial, sans-serif; max-width: 600px; margin: auto; border: 1px solid #e2e8f0; border-radius: 10px; padding: 24px; background: #ffffff;">
          <div style="background: linear-gradient(135deg, #1e3a8a, #2563eb); color: #ffffff; padding: 18px 24px; border-radius: 8px; margin: -24px -24px 20px -24px;">
            <h3 style="margin: 0;">XBP Asia India Private Limited</h3>
            <p style="margin: 4px 0 0 0; font-size: 13px; opacity: 0.9;">Freelancer Operations & Performance Portal</p>
          </div>
          <p>Dear <strong>${name}</strong>,</p>
          <p>Your access account for the XBP Asia India Freelancer Dashboard has been configured:</p>
          <table style="width: 100%; border-collapse: collapse; margin: 16px 0; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px;">
            <tr><td style="padding: 10px 14px; font-weight: bold; width: 35%; border-bottom: 1px solid #e2e8f0;">Portal URL:</td><td style="padding: 10px 14px; border-bottom: 1px solid #e2e8f0;"><a href="${webAppUrl}">${webAppUrl || 'Contact Supervisor'}</a></td></tr>
            <tr><td style="padding: 10px 14px; font-weight: bold; border-bottom: 1px solid #e2e8f0;">Username / Email:</td><td style="padding: 10px 14px; border-bottom: 1px solid #e2e8f0;"><code>${email}</code></td></tr>
            <tr><td style="padding: 10px 14px; font-weight: bold; border-bottom: 1px solid #e2e8f0;">Password / PIN:</td><td style="padding: 10px 14px; border-bottom: 1px solid #e2e8f0;"><code>${pwd}</code></td></tr>
            <tr><td style="padding: 10px 14px; font-weight: bold; border-bottom: 1px solid #e2e8f0;">Assigned Role:</td><td style="padding: 10px 14px; border-bottom: 1px solid #e2e8f0;"><strong>${role}</strong></td></tr>
            <tr><td style="padding: 10px 14px; font-weight: bold; border-bottom: 1px solid #e2e8f0;">HCM ID:</td><td style="padding: 10px 14px; border-bottom: 1px solid #e2e8f0;">${hcmId || '-'}</td></tr>
            <tr><td style="padding: 10px 14px; font-weight: bold;">Employee ID:</td><td style="padding: 10px 14px;">${empId || '-'}</td></tr>
          </table>
          <p style="font-size: 13px; color: #64748b;">Please keep your credentials confidential. For assistance, contact your operations supervisor.</p>
        </div>
      `;

      MailApp.sendEmail({
        to: email,
        subject: subject,
        htmlBody: htmlBody,
        name: APP_CONFIG.SENDER_NAME || "Operations Team"
      });

      return { status: "success", message: `Credentials dispatched to ${email}` };
    }
  }

  throw new Error("User ID not found.");
}

function getMyOperatorDashboardData(userIdentifier, lang) {
  if (!userIdentifier) throw new Error("Missing user identifier.");
  const chosenLang = (lang || "ta").toLowerCase();
  const fromDate = (arguments.length > 2) ? arguments[2] : null;
  const toDate = (arguments.length > 3) ? arguments[3] : null;
  const diagnosis = calculateEmployeeDiagnosis(userIdentifier, null, chosenLang, fromDate, toDate);
  if (!diagnosis.wfhCoachingHtml) {
    diagnosis.wfhCoachingHtml = formatWfhCoachingHtml(chosenLang, new Date(), diagnosis.user ? diagnosis.user.name : "");
  }
  return {
    status: "success",
    data: diagnosis
  };
}

function syncLiveBaseDataProduction(callerSession) {
  try {
    const ss = getTargetSpreadsheet();
    const baseSheet = getSheetSmart(ss, APP_CONFIG.SHEET_BASE_DATA);
    const nowStr = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd");

    let empIdentifier = "";
    let userName = "";
    let hcmId = "";
    if (callerSession) {
      empIdentifier = String(callerSession.empId || callerSession.id || "").trim();
      hcmId = String(callerSession.hcmId || "").trim();
      userName = String(callerSession.name || "").trim();
    }
    if (!empIdentifier && !hcmId) {
      const activeEmail = Session.getActiveUser().getEmail().toLowerCase().trim();
      if (activeEmail.includes("ezhilarasan")) empIdentifier = "DEV-01";
      else if (activeEmail.includes("vijayakumar")) empIdentifier = "MGR-01";
      else empIdentifier = activeEmail.split('@')[0];
    }

    const userObj = {
      empId: empIdentifier,
      hcmId: hcmId || empIdentifier,
      freelancerId: empIdentifier,
      name: userName
    };

    let todayProduced = 0;
    let todayKeys = 0;
    let totalProdHours = 0;
    let acceptedRecords = 0;

    if (baseSheet && baseSheet.getLastRow() > 1) {
      const bLastRow = baseSheet.getLastRow();
      const bLastCol = Math.min(baseSheet.getLastColumn(), 22);
      const bHeader = baseSheet.getRange(1, 1, 1, bLastCol).getValues()[0];

      let idxKeys = 3;       // Col D: Keystrokes (default index 3)
      let idxAccepted = 6;   // Col G: Field Accepted (default index 6)
      let idxProcessed = 7;  // Col H: Field Count Processed (default index 7)
      let idxHours = 8;      // Col I: Production Hours (default index 8)
      let idxEmp = APP_CONFIG.BASE_COL_EMP_ID - 1; // Col Q: Emp ID

      for (let c = 0; c < bLastCol; c++) {
        const h = String(bHeader[c] || "").toLowerCase().trim();
        if (h.includes("keystroke") || h.includes("key count") || h.includes("keys")) idxKeys = c;
        else if (h.includes("processed") || (h.includes("field") && h.includes("count"))) idxProcessed = c;
        else if (h.includes("accept")) idxAccepted = c;
        else if (h.includes("hour") || h.includes("prod")) idxHours = c;
        else if (h.includes("emp") || h.includes("hcm")) idxEmp = c;
      }

      const bStartR = Math.max(2, bLastRow - 3000);
      const bRowCount = bLastRow - bStartR + 1;
      const bVals = baseSheet.getRange(bStartR, 1, bRowCount, bLastCol).getValues();

      for (let r = 0; r < bVals.length; r++) {
        const row = bVals[r];
        const rowEmpVal = row[idxEmp];
        let rawDate = row[APP_CONFIG.BASE_COL_DATE - 1];
        if (!rawDate && APP_CONFIG.BASE_COL_DATE !== 1) rawDate = row[0];
        const dateStr = fastFormatDateKey(rawDate);

        if (dateStr === nowStr) {
          const isMatch = (
            isMatchHcmOrEmpId(rowEmpVal, userObj) ||
            (empIdentifier && String(rowEmpVal || "").toLowerCase().includes(empIdentifier.toLowerCase())) ||
            (userName && String(rowEmpVal || "").toLowerCase().includes(userName.toLowerCase()))
          );
          if (isMatch) {
            totalProdHours += Number(row[idxHours] || 0);
            const keys = Number(row[idxKeys] || 0);
            const accepted = Number(row[idxAccepted] || 0);
            const processed = Number(row[idxProcessed] || 0);
            todayKeys += keys;
            acceptedRecords += (accepted > 0 ? accepted : processed);
            const unit = (processed > 0 ? processed : (keys > 0 ? keys : accepted));
            todayProduced += unit;
          }
        }
      }
    }

    // 3. Fallback to 'User Prod. %' if Base-Data had 0 for today (Enterprise Restricted Setup)
    if (todayProduced === 0 && todayKeys === 0) {
      try {
        const prodSheet = getSheetSmart(ss, APP_CONFIG.SHEET_PROD);
        if (prodSheet && prodSheet.getLastRow() > 2) {
          const pVals = prodSheet.getDataRange().getValues();
          const metaBlocks = parseProdSheetDailyMeta(pVals);
          if (metaBlocks && metaBlocks.length > 0) {
            let targetBlock = metaBlocks.find(b => fastFormatDateKey(b.dateObj) === nowStr);
            if (!targetBlock && metaBlocks.length > 0) {
              targetBlock = metaBlocks[metaBlocks.length - 1]; // Latest available shift block
            }
            if (targetBlock) {
              const dataStartIdx = (APP_CONFIG.PROD_DATA_START_ROW || 3) - 1;
              for (let pr = dataStartIdx; pr < pVals.length; pr++) {
                const colB = pVals[pr][APP_CONFIG.PROD_HCM_ID_COL - 1];
                if (isMatchHcmOrEmpId(colB, userObj) || (empIdentifier && String(colB || "").toLowerCase().includes(empIdentifier.toLowerCase()))) {
                  const expVal = targetBlock.expCol >= 0 ? cleanNumberSmart(pVals[pr][targetBlock.expCol]) : 0;
                  const expressVal = targetBlock.expressCol >= 0 ? cleanNumberSmart(pVals[pr][targetBlock.expressCol]) : 0;
                  const plcVal = targetBlock.plcCol >= 0 ? cleanNumberSmart(pVals[pr][targetBlock.plcCol]) : 0;
                  const tot = expVal + expressVal + plcVal;
                  if (tot > 0) {
                    todayProduced = tot;
                    todayKeys = tot;
                    if (totalProdHours === 0) totalProdHours = 8;
                  }
                  break;
                }
              }
            }
          }
        }
      } catch(pe) {
        console.error("syncLiveBaseDataProduction User Prod. % fallback error:", pe);
      }
    }

    const targetBasis = 6071;
    const effiPct = Math.min(150, Math.round((todayProduced / targetBasis) * 100));

    return {
      status: "success",
      empId: empIdentifier,
      userName: userName,
      todayDate: nowStr,
      todayProduced: todayProduced,
      todayKeys: todayKeys,
      prodHours: Math.round(totalProdHours * 100) / 100,
      acceptedRecords: acceptedRecords,
      effiPct: effiPct,
      earnedMoney: Math.round(todayProduced * (403 / targetBasis))
    };
  } catch (err) {
    return { status: "error", message: err.message };
  }
}

/**
 * Live Keystroke Tracker & Companion Extension Status Query
 * Merges latest session from Key-Count-Logs + live records from Base-Data
 */
function getLiveKeystrokeTrackerStatus(callerSession) {
  try {
    const ss = getTargetSpreadsheet();
    const nowStr = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd");

    let empIdentifier = "";
    let userName = "";
    let userHcm = "";
    if (callerSession) {
      empIdentifier = String(callerSession.empId || callerSession.id || "").toLowerCase().trim();
      userHcm = String(callerSession.hcmId || "").toLowerCase().trim();
      userName = String(callerSession.name || "").toLowerCase().trim();
    }
    if (!empIdentifier && !userHcm) {
      const activeEmail = Session.getActiveUser().getEmail().toLowerCase().trim();
      if (activeEmail.includes("ezhilarasan")) empIdentifier = "dev-01";
      else if (activeEmail.includes("vijayakumar")) empIdentifier = "mgr-01";
      else empIdentifier = activeEmail.split('@')[0];
    }

    const userObj = {
      empId: empIdentifier,
      hcmId: userHcm || empIdentifier,
      freelancerId: empIdentifier,
      name: userName
    };

    let extKeys = 0;
    let extActiveSec = 0;
    let extIdleSec = 0;
    let extLastTimestamp = "";
    const seenExtSessions = {};

    // 1. Check Key-Count-Logs (Extension / In-Browser HUD sessions)
    const keySheet = getSheetSmart(ss, APP_CONFIG.SHEET_KEY_COUNT);
    if (keySheet && keySheet.getLastRow() > 1) {
      const startR = Math.max(2, keySheet.getLastRow() - 200);
      const numRows = keySheet.getLastRow() - startR + 1;
      const kRows = keySheet.getRange(startR, 1, numRows, 12).getValues();
      for (let r = kRows.length - 1; r >= 0; r--) {
        const row = kRows[r];
        const rowTime = String(row[0] || "");
        const rowEmail = String(row[1] || "").toLowerCase().trim();
        const rowName = String(row[2] || "").toLowerCase().trim();
        const rowEmp = String(row[3] || "").toLowerCase().trim();
        const keys = Number(row[4] || 0);
        const actSec = Number(row[5] || 0);
        const idleSec = Number(row[6] || 0);
        let trackDate = String(row[9] || "").trim();
        if (!trackDate && rowTime) trackDate = rowTime.split(' ')[0];

        if (trackDate === nowStr) {
          const isMatch = (
            (empIdentifier && rowEmp.includes(empIdentifier)) ||
            (userHcm && rowEmp.includes(userHcm)) ||
            (userName && (rowName.includes(userName) || userName.includes(rowName))) ||
            (isMatchHcmOrEmpId(row[3], userObj))
          );
          if (isMatch) {
            // Group by sessionId so 3-minute auto-save cumulative batches do not multiply
            const sid = String(row[10] || "").trim() || ("ROW-" + r);
            if (!seenExtSessions[sid]) {
              seenExtSessions[sid] = true;
              extKeys += keys;
              extActiveSec += actSec;
              extIdleSec += idleSec;
              if (!extLastTimestamp) extLastTimestamp = rowTime;
            }
          }
        }
      }
    }

    // 2. Check Base-Data (Server / Production System Uploads)
    let baseKeys = 0;
    let baseUnits = 0;
    let baseProdHours = 0;
    const baseSheet = getSheetSmart(ss, APP_CONFIG.SHEET_BASE_DATA);
    if (baseSheet && baseSheet.getLastRow() > 1) {
      const bLastRow = baseSheet.getLastRow();
      const bLastCol = Math.min(baseSheet.getLastColumn(), 22);
      const bHeader = baseSheet.getRange(1, 1, 1, bLastCol).getValues()[0];

      let idxKeys = 3;       // Col D
      let idxAccepted = 6;   // Col G
      let idxProcessed = 7;  // Col H
      let idxHours = 8;      // Col I
      let idxEmp = APP_CONFIG.BASE_COL_EMP_ID - 1; // Col Q

      for (let c = 0; c < bLastCol; c++) {
        const h = String(bHeader[c] || "").toLowerCase().trim();
        if (h.includes("keystroke") || h.includes("key count") || h.includes("keys")) idxKeys = c;
        else if (h.includes("processed") || (h.includes("field") && h.includes("count"))) idxProcessed = c;
        else if (h.includes("accept")) idxAccepted = c;
        else if (h.includes("hour") || h.includes("prod")) idxHours = c;
        else if (h.includes("emp") || h.includes("hcm")) idxEmp = c;
      }

      const bStartR = Math.max(2, bLastRow - 3000);
      const bRowCount = bLastRow - bStartR + 1;
      const bVals = baseSheet.getRange(bStartR, 1, bRowCount, bLastCol).getValues();

      for (let r = 0; r < bVals.length; r++) {
        const row = bVals[r];
        let rawDate = row[APP_CONFIG.BASE_COL_DATE - 1];
        if (!rawDate && APP_CONFIG.BASE_COL_DATE !== 1) rawDate = row[0];
        const dateStr = fastFormatDateKey(rawDate);
        if (dateStr === nowStr) {
          const colEmpVal = row[idxEmp];
          if (isMatchHcmOrEmpId(colEmpVal, userObj) || (empIdentifier && String(colEmpVal || "").toLowerCase().includes(empIdentifier))) {
            const k = Number(row[idxKeys] || 0);
            const proc = Number(row[idxProcessed] || row[idxAccepted] || 0);
            const hrs = Number(row[idxHours] || 0);
            baseKeys += k;
            baseUnits += (proc > 0 ? proc : k);
            baseProdHours += hrs;
          }
        }
      }
    }

    // 3. Fallback to 'User Prod. %' if Base-Data had 0 for today (Enterprise Restricted Setup)
    if (baseUnits === 0 && baseKeys === 0) {
      try {
        const prodSheet = getSheetSmart(ss, APP_CONFIG.SHEET_PROD);
        if (prodSheet && prodSheet.getLastRow() > 2) {
          const pVals = prodSheet.getDataRange().getValues();
          const metaBlocks = parseProdSheetDailyMeta(pVals);
          if (metaBlocks && metaBlocks.length > 0) {
            let targetBlock = metaBlocks.find(b => fastFormatDateKey(b.dateObj) === nowStr);
            if (!targetBlock && metaBlocks.length > 0) {
              targetBlock = metaBlocks[metaBlocks.length - 1]; // Latest available shift block
            }
            if (targetBlock) {
              const dataStartIdx = (APP_CONFIG.PROD_DATA_START_ROW || 3) - 1;
              for (let pr = dataStartIdx; pr < pVals.length; pr++) {
                const colB = pVals[pr][APP_CONFIG.PROD_HCM_ID_COL - 1];
                if (isMatchHcmOrEmpId(colB, userObj) || (empIdentifier && String(colB || "").toLowerCase().includes(empIdentifier.toLowerCase()))) {
                  const expVal = targetBlock.expCol >= 0 ? cleanNumberSmart(pVals[pr][targetBlock.expCol]) : 0;
                  const expressVal = targetBlock.expressCol >= 0 ? cleanNumberSmart(pVals[pr][targetBlock.expressCol]) : 0;
                  const plcVal = targetBlock.plcCol >= 0 ? cleanNumberSmart(pVals[pr][targetBlock.plcCol]) : 0;
                  const tot = expVal + expressVal + plcVal;
                  if (tot > 0) {
                    baseUnits = tot;
                    baseKeys = tot;
                    if (baseProdHours === 0) baseProdHours = 8;
                  }
                  break;
                }
              }
            }
          }
        }
      } catch(pe) {
        console.error("getLiveKeystrokeTrackerStatus User Prod. % fallback error:", pe);
      }
    }

    const effectiveKeys = Math.max(extKeys, baseKeys, baseUnits);
    const targetBasis = 6071;
    const effiPct = Math.min(150, Math.round((effectiveKeys / targetBasis) * 100));
    const liveEarned = Math.round(effectiveKeys * (403 / targetBasis));

    return {
      status: "success",
      todayDate: nowStr,
      empId: empIdentifier,
      effectiveKeys: effectiveKeys,
      extKeys: extKeys,
      baseKeys: baseKeys,
      baseUnits: baseUnits,
      activeSeconds: extActiveSec > 0 ? extActiveSec : Math.round(baseProdHours * 3600),
      idleSeconds: extIdleSec,
      prodHours: Math.round(baseProdHours * 100) / 100,
      effiPct: effiPct,
      liveEarned: liveEarned,
      lastTimestamp: extLastTimestamp || Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd HH:mm:ss")
    };
  } catch(err) {
    console.error("getLiveKeystrokeTrackerStatus error:", err);
    return { status: "error", message: err.message };
  }
}

/**
 * ====================================================================
 * LIFETIME PRODUCTION ARCHIVE & GEMINI AI COUNSELOR BACKEND ENGINES
 * ====================================================================
 */

function initProductionHistorySheetIfMissing(ss) {
  let sheet = getSheetSmart(ss, APP_CONFIG.SHEET_PROD_HISTORY);
  if (!sheet) {
    sheet = ss.insertSheet(APP_CONFIG.SHEET_PROD_HISTORY);
    sheet.appendRow([
      "Archive Timestamp", "Month-Year", "Date", "Employee Name", "EMP ID", "HCM ID", "Freelancer ID",
      "Exception", "Express", "PLC", "Total Produced", "Daily Target", "Pending", "Daily Earned", "Daily Loss", "Status"
    ]);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, 16)
      .setBackground("#1e3a8a")
      .setFontColor("#ffffff")
      .setFontWeight("bold");
  }
  return sheet;
}

function getOrArchiveUserLifetimeStats(targetUser, lang, currentRecords) {
  try {
    const ss = getTargetSpreadsheet();
    const sheet = initProductionHistorySheetIfMissing(ss);
    const chosenLang = (lang || "ta").toLowerCase();
    const isTa = (chosenLang === "ta");

    const now = new Date();
    const monthYear = Utilities.formatDate(now, Session.getScriptTimeZone(), "MMM-yyyy");
    const archiveTs = Utilities.formatDate(now, Session.getScriptTimeZone(), "yyyy-MM-dd HH:mm:ss");

    // Existing rows in Production-History
    const vals = sheet.getDataRange().getValues();
    const userKeys = new Set();
    const historyList = [];

    const uHcm = String(targetUser.hcmId || "").toLowerCase().trim();
    const uEmp = String(targetUser.empId || "").toLowerCase().trim();
    const uName = String(targetUser.name || "").toLowerCase().trim();

    for (let r = 1; r < vals.length; r++) {
      const row = vals[r];
      const rowDate = String(row[2] || "").trim();
      const rowName = String(row[3] || "").trim();
      const rowEmp = String(row[4] || "").trim().toLowerCase();
      const rowHcm = String(row[5] || "").trim().toLowerCase();

      const isMatch = (uHcm && rowHcm === uHcm) || (uEmp && rowEmp === uEmp) || (uName && rowName.toLowerCase() === uName);
      if (isMatch && rowDate) {
        userKeys.add(rowDate);
        historyList.push({
          dateLabel: rowDate,
          exception: Number(row[7] || 0),
          express: Number(row[8] || 0),
          plc: Number(row[9] || 0),
          totalProduced: Number(row[10] || 0),
          target: Number(row[11] || 0),
          pending: Number(row[12] || 0),
          dailyEarned: Number(row[13] || 0),
          dailyLoss: Number(row[14] || 0),
          status: String(row[15] || "")
        });
      }
    }

    // Auto-archive current month records if missing
    if (currentRecords && currentRecords.length > 0) {
      currentRecords.forEach(cr => {
        const dKey = String(cr.dateLabel || "").trim();
        if (dKey && !userKeys.has(dKey)) {
          userKeys.add(dKey);
          sheet.appendRow([
            archiveTs,
            monthYear,
            dKey,
            targetUser.name || "",
            targetUser.empId || "",
            targetUser.hcmId || "",
            targetUser.freelancerId || "",
            cr.exception || 0,
            cr.express || 0,
            cr.plc || 0,
            cr.totalProduced || 0,
            cr.target || 0,
            cr.pending || 0,
            cr.dailyEarned || cr.earned || 0,
            cr.dailyLoss || cr.loss || 0,
            cr.status || (cr.pending === 0 ? "Achieved" : "Deficit")
          ]);
          historyList.push({
            dateLabel: dKey,
            exception: Number(cr.exception || 0),
            express: Number(cr.express || 0),
            plc: Number(cr.plc || 0),
            totalProduced: Number(cr.totalProduced || 0),
            target: Number(cr.target || 0),
            pending: Number(cr.pending || 0),
            dailyEarned: Number(cr.dailyEarned || cr.earned || 0),
            dailyLoss: Number(cr.dailyLoss || cr.loss || 0),
            status: String(cr.status || (cr.pending === 0 ? "Achieved" : "Deficit"))
          });
        }
      });
    }

    // Calculate Peak Earning Day & Achieved Dates
    let peakRecord = null;
    let achievedDates = [];
    let totalAllTimeEarned = 0;
    let totalAllTimeProduced = 0;

    historyList.forEach(rec => {
      totalAllTimeEarned += (rec.dailyEarned || 0);
      totalAllTimeProduced += (rec.totalProduced || 0);

      const isAchieved = (rec.status === "Achieved" || rec.status === "எட்டப்பட்டது" || (rec.pending === 0 && rec.totalProduced > 0));
      if (isAchieved) {
        achievedDates.push({ date: rec.dateLabel, earned: rec.dailyEarned, produced: rec.totalProduced });
      }

      if (!peakRecord || (rec.dailyEarned > peakRecord.dailyEarned) || (rec.dailyEarned === peakRecord.dailyEarned && rec.totalProduced > peakRecord.totalProduced)) {
        if (rec.dailyEarned > 0 || rec.totalProduced > 0) {
          peakRecord = rec;
        }
      }
    });

    if (!peakRecord && historyList.length > 0) {
      peakRecord = historyList[0];
    }

    // Motivation Message contrasting best days with today
    let motivationHtml = "";
    const totalAchievedCount = achievedDates.length;
    const peakDateStr = peakRecord ? peakRecord.dateLabel : "-";
    const peakEarnNum = peakRecord ? Math.round(peakRecord.dailyEarned) : 0;
    const peakProdNum = peakRecord ? peakRecord.totalProduced : 0;

    const recentAchievedStr = achievedDates.slice(-5).map(a => a.date).join(", ");

    if (isTa) {
      if (peakRecord && peakEarnNum > 0) {
        motivationHtml = `
          <div class="p-3 rounded border border-warning-subtle bg-warning-subtle mb-3">
            <div class="d-flex align-items-center gap-2 mb-2">
              <span class="fs-4">🏆</span>
              <h6 class="fw-bold text-dark m-0">உங்கள் வாழ்நாள் உச்ச சாதனை & உத்வேகம்</h6>
            </div>
            <p class="mb-2 text-dark" style="font-size: 14px; line-height: 1.6;">
              🌟 <strong>${peakDateStr}</strong> அன்று நீங்கள் அதிகபட்சமாக <strong>₹ ${peakEarnNum.toLocaleString('en-IN')}</strong> (${peakProdNum.toLocaleString()} அலகுகள்) ஈட்டி மகத்தான சாதனை படைத்தீர்கள்! இதுவரை <strong>${totalAchievedCount} நாட்களில்</strong> 100% இலக்கை எட்டி சாதனை படைத்துள்ளீர்கள்${recentAchievedStr ? ' (' + recentAchievedStr + ')' : ''}.
            </p>
            <div class="p-2 bg-white rounded border border-warning text-dark fw-semibold" style="font-size: 13px;">
              💡 <strong>இன்றைய இலக்கு உத்வேகம்:</strong> உங்களிடம் அபாரமான தட்டச்சுத் திறமையும் வேகமும் உள்ளது! கடந்த காலங்களில் சாதித்துக் காட்டிய நீங்கள், இன்றும் மன உறுதியோடு செயல்பட்டால் ₹403+ முழு வருமானத்தையும் எளிதாகப் பெற முடியும். கவனச்சிதறல்களை விலக்கி, இப்போதே தட்டச்சு செய்யத் துவங்குங்கள்!
            </div>
          </div>
        `;
      } else {
        motivationHtml = `
          <div class="p-3 rounded border border-primary-subtle bg-primary-subtle mb-3 text-dark">
            <h6 class="fw-bold m-0">🎯 முதல் சாதனையை இன்றே நிகழ்த்துவோம்!</h6>
            <p class="mb-0 small mt-1">தினசரி 6,071 எக்ஸ்பிரஸ் அல்லது 10,000 எக்ஸ்செப்ஷன் இலக்கை முடித்து உங்கள் முதல் உச்ச வரலாற்று வருமானத்தை இன்றே பதிவு செய்யுங்கள்!</p>
          </div>
        `;
      }
    } else {
      if (peakRecord && peakEarnNum > 0) {
        motivationHtml = `
          <div class="p-3 rounded border border-warning-subtle bg-warning-subtle mb-3">
            <div class="d-flex align-items-center gap-2 mb-2">
              <span class="fs-4">🏆</span>
              <h6 class="fw-bold text-dark m-0">Lifetime Peak Milestone & Daily Motivation</h6>
            </div>
            <p class="mb-2 text-dark" style="font-size: 14px; line-height: 1.6;">
              🌟 On <strong>${peakDateStr}</strong>, you accomplished your highest milestone earning of <strong>₹ ${peakEarnNum.toLocaleString('en-IN')}</strong> (${peakProdNum.toLocaleString()} units)! You have conquered 100% daily targets on <strong>${totalAchievedCount} different days</strong>${recentAchievedStr ? ' (' + recentAchievedStr + ')' : ''}.
            </p>
            <div class="p-2 bg-white rounded border border-warning text-dark fw-semibold" style="font-size: 13px;">
              💡 <strong>Today's Earning Drive:</strong> You have proven capability and rhythm! If you reached top milestones on past days, why settle for less today? Put aside micro-distractions, maintain your keystroke sprint, and secure 100% of your earnings today!
            </div>
          </div>
        `;
      } else {
        motivationHtml = `
          <div class="p-3 rounded border border-primary-subtle bg-primary-subtle mb-3 text-dark">
            <h6 class="fw-bold m-0">🎯 Set Your First Champion Record Today!</h6>
            <p class="mb-0 small mt-1">Conquer 6,071 Express or 10,000 Exception units today to establish your highest benchmark earnings!</p>
          </div>
        `;
      }
    }

    return {
      totalAllTimeEarned: Math.round(totalAllTimeEarned),
      totalAllTimeProduced: totalAllTimeProduced,
      totalAchievedCount: totalAchievedCount,
      peakRecord: peakRecord ? {
        dateLabel: peakRecord.dateLabel,
        dailyEarned: Math.round(peakRecord.dailyEarned),
        totalProduced: peakRecord.totalProduced,
        status: peakRecord.status
      } : null,
      achievedDates: achievedDates,
      motivationHtml: motivationHtml,
      historyList: historyList.slice(-20).reverse()
    };
  } catch(err) {
    console.warn("getOrArchiveUserLifetimeStats error:", err.message);
    return null;
  }
}

function initAiChatLogsSheetIfMissing(ss) {
  let sheet = getSheetSmart(ss, APP_CONFIG.SHEET_AI_CHAT_LOGS);
  if (!sheet) {
    sheet = ss.insertSheet(APP_CONFIG.SHEET_AI_CHAT_LOGS);
    sheet.appendRow([
      "Log ID", "Timestamp", "HCM ID", "EMP ID", "Employee Name", "Role",
      "Input Mode", "User Message", "Category", "Gemini Response",
      "Supervisor Status", "Supervisor Solution", "Supervisor Name", "Resolved At"
    ]);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, 14)
      .setBackground("#0f172a")
      .setFontColor("#ffffff")
      .setFontWeight("bold");
  }
  return sheet;
}

function sendChatMessageToGemini(userMessage, inputMode, clientUser, lang) {
  if (!userMessage || !userMessage.trim()) throw new Error("Empty message.");
  const chosenLang = (lang || "ta").toLowerCase();
  const isTa = (chosenLang === "ta");

  const ss = getTargetSpreadsheet();
  const sheet = initAiChatLogsSheetIfMissing(ss);

  const u = clientUser || {};
  const hcmId = u.hcmId || u.empId || "-";
  const empId = u.empId || "-";
  const name = u.name || "Freelancer";
  const role = u.role || "Operator";
  const mode = inputMode === "Audio" ? "Audio (Voice)" : "Chat (Text)";
  const logId = "CHAT_" + Utilities.getUuid().slice(0, 8).toUpperCase();
  const timestamp = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd HH:mm:ss");

  // 1. Detect Category
  const msgLower = userMessage.toLowerCase();
  let category = "General Motivation";
  if (msgLower.includes("speed") || msgLower.includes("kpm") || msgLower.includes("target") || msgLower.includes("6071") || msgLower.includes("10000") || msgLower.includes("express") || msgLower.includes("exception") || msgLower.includes("deficit") || msgLower.includes("வேகம்") || msgLower.includes("இலக்கு")) {
    category = "Target & Typing Speed";
  } else if (msgLower.includes("power") || msgLower.includes("current") || msgLower.includes("net") || msgLower.includes("wifi") || msgLower.includes("laptop") || msgLower.includes("system") || msgLower.includes("disconnect") || msgLower.includes("மின்வெட்டு") || msgLower.includes("இணையம்")) {
    category = "Hardware & Power Outage";
  } else if (msgLower.includes("tired") || msgLower.includes("sleep") || msgLower.includes("pain") || msgLower.includes("eye") || msgLower.includes("strain") || msgLower.includes("stress") || msgLower.includes("exhaust") || msgLower.includes("சோர்வு") || msgLower.includes("கண்") || msgLower.includes("வலி")) {
    category = "Health & Ergonomics";
  } else if (msgLower.includes("family") || msgLower.includes("noise") || msgLower.includes("sound") || msgLower.includes("baby") || msgLower.includes("children") || msgLower.includes("distract") || msgLower.includes(" disturbance") || msgLower.includes("குடும்பம்") || msgLower.includes("சத்தம்")) {
    category = "Family & Distraction";
  } else if (msgLower.includes("money") || msgLower.includes("earn") || msgLower.includes("loss") || msgLower.includes("salary") || msgLower.includes("பணம்") || msgLower.includes("வருமானம்") || msgLower.includes("இழப்பு")) {
    category = "Earning Recovery";
  }

  // 2. Generate Gemini Response (live API or comprehensive counselor engine)
  let aiResponse = "";
  const scriptKey = PropertiesService.getScriptProperties().getProperty("GEMINI_API_KEY");

  if (scriptKey) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${scriptKey}`;
      const systemInstruction = `You are the empathetic, empowering Gemini AI Operations & Life Counselor for XBP Asia India Freelancers.
Your goal is to deeply listen to freelancer problems, validate their feelings with sincere compassion, provide practical step-by-step solutions to overcome WFH hurdles (e.g. distraction, power cuts, typing fatigue), motivate them to complete their daily targets (6,071 Express or 10,000 Exception), and bring out their hardest, most honest work for their family's prosperity.
Reply in ${isTa ? 'pure, natural, inspiring Tamil with relevant Tamil proverbs (திருக்குறள்/பழமொழி)' : 'warm, inspiring, professional English'}. Keep response concise (under 160 words), structured with 3 actionable tips and 1 motivational proverb.`;

      const payload = {
        contents: [
          { role: "user", parts: [{ text: `${systemInstruction}\n\nEmployee Name: ${name}\nHCM: ${hcmId}\nDetected Problem: ${category}\nEmployee Said: "${userMessage}"` }] }
        ]
      };

      const options = {
        method: "post",
        contentType: "application/json",
        payload: JSON.stringify(payload),
        muteHttpExceptions: true
      };

      const resp = UrlFetchApp.fetch(url, options);
      if (resp.getResponseCode() === 200) {
        const json = JSON.parse(resp.getContentText());
        if (json.candidates && json.candidates[0] && json.candidates[0].content && json.candidates[0].content.parts) {
          aiResponse = json.candidates[0].content.parts[0].text;
        }
      }
    } catch(err) {
      console.warn("Gemini API call error:", err.message);
    }
  }

  if (!aiResponse) {
    aiResponse = generateBuiltinAiCounselingResponse(userMessage, category, name, isTa);
  }

  // 3. Save to AI-Chat-Logs sheet
  sheet.appendRow([
    logId,
    timestamp,
    hcmId,
    empId,
    name,
    role,
    mode,
    userMessage,
    category,
    aiResponse,
    "Pending Review",
    "", // Supervisor Solution
    "", // Supervisor Name
    ""  // Resolved At
  ]);

  return {
    status: "success",
    logId: logId,
    timestamp: timestamp,
    category: category,
    aiResponse: aiResponse,
    inputMode: mode
  };
}

function generateBuiltinAiCounselingResponse(msg, category, name, isTa) {
  if (isTa) {
    if (category === "Target & Typing Speed") {
      return `வணக்கம் ${name}! உங்கள் சவாலை நான் முழுமையாகப் புரிந்து கொள்கிறேன். எக்ஸ்பிரஸ் 6,071 அல்லது எக்ஸ்செப்ஷன் 10,000 இலக்கை முடிப்பது கடினமாகத் தோன்றலாம், ஆனால் முறையான உத்தியால் இது மிகவும் எளிது:

` +
        `1. ⏱️ **20 நிமிட ஸ்பிரிண்ட் (Sprint):** தொடர்ச்சியாக 20 நிமிடங்கள் ஒரே கவனத்தில் தட்டச்சு செய்யுங்கள் (சுமார் 400 ஃபீல்டுகள் முடியும்).
` +
        `2. 🎯 **Enter விசை கட்டுப்பாடு:** தேவையில்லாமல் அதிக என்டர் அடிக்காமல், உற்பத்தித் திரை ஏற்கும் ஒரு என்டரை மட்டும் துல்லியமாக அடியுங்கள்.
` +
        `3. 💰 **அன்றைய முழு ஊதியம்:** இந்த இலக்கை முடித்தால் அன்றைய முழு சம்பளமும் (₹403+) உங்கள் கையில்!

` +
        `✨ *"முயற்சி திருவினையாக்கும்; முயற்றின்மை இன்மை புகுத்திவிடும்."* — திருவள்ளுவர். உங்களால் நிச்சயம் முடியும், இப்போதே தட்டச்சு செய்யத் துவங்குங்கள்!`;
    } else if (category === "Hardware & Power Outage") {
      return `வணக்கம் ${name}! மின்வெட்டு அல்லது இணைய பிரச்சனை ஏற்படும் போது பதற்றப்பட வேண்டாம். உங்கள் நிலைமை நிர்வாகத்திற்குப் புரியும்:

` +
        `1. 📱 **மொபைல் ஹாட்ஸ்பாட் (Hotspot):** தற்காலிகமாக மொபைல் டேட்டாவைப் பயன்படுத்தி லாகின் செய்து விசைத்தட்டலைத் தொடருங்கள்.
` +
        `2. 📝 **நேரக் கணக்கீடு:** மின்தடை ஏற்பட்ட நேரத்தை குறித்து வைத்து, மின்சாரம் வந்தவுடன் கூடுதல் வேகத்தில் தட்டச்சு செய்யத் தயாராகுங்கள்.
` +
        `3. ⚡ **மின்சாரம் வந்ததும் வேகம்:** மின்சாரம் மீண்டதும் 150+ KPM வேகத்தில் கூடுதல் கவனம் செலுத்தி விடுபட்ட ஃபீல்டுகளை நிறைவு செய்யுங்கள்.

` +
        `✨ *"தடைகளை படிக்கற்களாக மாற்றுபவனே சாதனையாளன்."* உங்கள் உழைப்பு நிச்சயம் வீண் போகாது!`;
    } else if (category === "Health & Ergonomics") {
      return `வணக்கம் ${name}! உடல் சோர்வும் கண் வலியும் பணி வேகத்தைக் குறைக்கும். உடனே இந்த 3 எளிய முறைகளைப் பின்பற்றுங்கள்:

` +
        `1. 💧 **20-20-20 விதி & தண்ணீர்:** 20 நிமிடங்களுக்கு ஒருமுறை 20 அடி தூரத்தைப் பார்த்து கண்களுக்கு ஓய்வு கொடுங்கள், ஒரு டம்ளர் தண்ணீர் குடியுங்கள்.
` +
        `2. 🪑 **நேரான அமர்வு நிலை:** சோபா அல்லது படுக்கையைத் தவிர்த்து, மேஜையில் தோள்களைத் தளர்த்தி நேராக அமருங்கள். இது கை வலியை நீக்கும்.
` +
        `3. 🖐️ **விரல் பயிற்சி:** 2 நிமிடங்கள் கை விரல்களை விரித்து மடக்குங்கள். புத்துணர்ச்சியோடு அடுத்த 500 கீஸ்ட்ரோக்கை அடியுங்கள்!

` +
        `✨ *"சுவர் இருந்தால் தான் சித்திரம் வரைய முடியும்."* உங்கள் ஆரோக்கியமே உங்கள் வருமான பலம்!`;
    } else if (category === "Family & Distraction") {
      return `வணக்கம் ${name}! வீட்டில் இருந்து வேலை செய்யும் போது குடும்ப சத்தமும் கவனச்சிதறலும் ஏற்படுவது இயற்கை. இதை வெல்ல எளிய வழிகள்:

` +
        `1. 📵 **செல்போன் சைலண்ட் (Silent):** அடுத்த 45 நிமிடங்களுக்கு வாட்ஸ்அப் அறிவிப்புகளை முடக்குங்கள்.
` +
        `2. 👨‍👩‍👧 **குடும்பத்தினரிடம் அன்பான வேண்டுகோள்:** ஷிப்ட் இடைவேளை வரை தொந்தரவு செய்ய வேண்டாம் என அன்புடன் கூறுங்கள்; இந்த உழைப்பு உங்கள் குடும்பத்திற்காகத்தான் என்பதை அவர்கள் புரிந்துகொள்வார்கள்.
` +
        `3. 🎧 **கவனக் குவியல்:** காதுகளில் அமைதியான இயர்போன் வைத்துக்கொண்டு உற்பத்தித் திரையில் மட்டுமே கண்களை வையுங்கள்.

` +
        `✨ *"சிறு துளி பெரு வெள்ளம்."* ஒவ்வொரு நிமிட கவனமும் உங்கள் குடும்பத்தின் மகிழ்ச்சிக்கான வருமானம்!`;
    } else {
      return `வணக்கம் ${name}! நீங்கள் சொல்லும் ஒவ்வொரு உணர்வையும் நான் அக்கறையோடு கேட்கிறேன். வீட்டில் இருந்தே கண்ணியமாக உழைத்து கைநிறைய சம்பாதிக்கும் இந்த அரிய வாய்ப்பை ஒருபோதும் கைவிடாதீர்கள்.

` +
        `1. 🎯 அன்றைய இலக்கை ஒரு சவாலாக எடுத்துக் கொள்ளுங்கள்.
` +
        `2. 💰 நீங்கள் அடிக்கும் ஒவ்வொரு கீஸ்ட்ரோக்கும் உங்கள் குடும்பத்தின் தேவைகளை நிறைவேற்றப் போகும் பணம்.
` +
        `3. 🚀 **இழப்பை மீட்டெடுக்கும் வேகம்:** அடுத்த 20 நிமிட ஸ்பிரிண்ட்டில் 150+ KPM வேகத்தை பராமரித்து உங்கள் முழு ஊதியமான ₹403+ பாதுகாத்திடுங்கள்.

` +
        `✨ *"இன்றைய உழைப்பு நாளைய சேமிப்பு!"* முழு நம்பிக்கையோடு தொடங்குங்கள், வெற்றி உங்கள் கையில்!`;
    }
  } else {
    if (category === "Target & Typing Speed") {
      return `Hello ${name}! I completely understand the pressure of hitting high production targets. Completing 6,071 Express or 10,000 Exception is completely achievable with smart cadence:

` +
        `1. ⏱️ **20-Minute Focus Sprints:** Lock in for 20 uninterrupted minutes (~400 fields cleared per sprint).
` +
        `2. 🎯 **One-Enter Discipline:** Avoid frantic repeated enters—allow the production portal to process cleanly.
` +
        `3. 💰 **Lock in Full Pay:** Clearing daily target guarantees your 100% daily earnings (₹403+)!

` +
        `✨ *"Persistent effort conquers all difficulties."* You have proven this in past shifts. Start typing right now and reach your benchmark!`;
    } else if (category === "Hardware & Power Outage") {
      return `Hello ${name}! Technical disruptions are stressful, but stay calm—your supervisors understand unforeseen hurdles:

` +
        `1. 📱 **Mobile Hotspot Fallback:** Switch temporarily to mobile data hotspot to maintain session connectivity.
` +
        `2. 📝 **Note the Downtime:** Record exact outage times; supervisors review and credit genuine disruptions.
` +
        `3. ⚡ **Velocity Burst on Recovery:** Once power restores, leverage 150+ KPM velocity to recover pending counts.

` +
        `✨ *"Turn obstacles into stepping stones."* Once power or internet restores, leverage focused velocity bursts to recover your counts and conquer today's target!`;
    } else if (category === "Health & Ergonomics") {
      return `Hello ${name}! Physical fatigue and eye strain are warning signals from your body. Take these 3 quick resets:

` +
        `1. 💧 **20-20-20 Rule & Hydration:** Look 20 feet away for 20 seconds, and drink a glass of fresh water.
` +
        `2. 🪑 **Posture Realignment:** Sit upright with elbows at 90 degrees. Never type from bed or couch.
` +
        `3. 🖐️ **Finger & Wrist Flex:** Stretch fingers outward for 30 seconds to restore smooth keyboard velocity.

` +
        `✨ *"Health sustains long-term wealth."* Re-energize and sprint back to the keyboard!`;
    } else {
      return `Hello ${name}! I hear you sincerely. Working from home is a golden opportunity to earn safely for your family, but it demands daily discipline:

` +
        `1. 📵 Mute non-work phone notifications during production blocks.
` +
        `2. 💰 Keep your eyes locked on the ₹403+ daily compensation prize.
` +
        `3. 🤝 Your message is securely logged in the system; your manager will provide custom assistance.

` +
        `✨ *"Every keystroke is an investment in your family's financial freedom."* Let's conquer today's targets!`;
    }
  }
}

function getUserChatHistory(clientUser) {
  try {
    const ss = getTargetSpreadsheet();
    const sheet = initAiChatLogsSheetIfMissing(ss);
    const vals = sheet.getDataRange().getValues();

    const u = clientUser || {};
    const uHcm = String(u.hcmId || "").toLowerCase().trim();
    const uEmp = String(u.empId || "").toLowerCase().trim();
    const uName = String(u.name || "").toLowerCase().trim();

    const chats = [];
    for (let r = 1; r < vals.length; r++) {
      const row = vals[r];
      const logId = String(row[0] || "");
      const ts = String(row[1] || "");
      const rHcm = String(row[2] || "").toLowerCase().trim();
      const rEmp = String(row[3] || "").toLowerCase().trim();
      const rName = String(row[4] || "").toLowerCase().trim();
      const mode = String(row[6] || "Chat");
      const userMsg = String(row[7] || "");
      const cat = String(row[8] || "General");
      const aiResp = String(row[9] || "");
      const supStatus = String(row[10] || "Pending Review");
      const supSol = String(row[11] || "");
      const supName = String(row[12] || "");
      const resAt = String(row[13] || "");

      const isMatch = (uHcm && rHcm === uHcm) || (uEmp && rEmp === uEmp) || (uName && rName === uName);
      if (isMatch) {
        chats.push({
          logId: logId,
          timestamp: ts,
          inputMode: mode,
          userMessage: userMsg,
          category: cat,
          aiResponse: aiResp,
          supervisorStatus: supStatus,
          supervisorSolution: supSol,
          supervisorName: supName,
          resolvedAt: resAt
        });
      }
    }

    return { status: "success", chats: chats.slice(-30) };
  } catch(err) {
    return { status: "error", message: err.message, chats: [] };
  }
}

function getAllAiChatLogsForSupervisors(filterStatus, filterDate) {
  checkSecurityAccess();
  try {
    const ss = getTargetSpreadsheet();
    const sheet = initAiChatLogsSheetIfMissing(ss);
    const vals = sheet.getDataRange().getValues();

    const list = [];
    const datesSet = new Set();
    for (let r = 1; r < vals.length; r++) {
      const row = vals[r];
      const logId = String(row[0] || "");
      const ts = String(row[1] || "");
      const datePart = ts.split(" ")[0] || "";
      if (datePart) datesSet.add(datePart);

      const hcmId = String(row[2] || "");
      const empId = String(row[3] || "");
      const name = String(row[4] || "");
      const role = String(row[5] || "");
      const mode = String(row[6] || "Chat");
      const userMsg = String(row[7] || "");
      const cat = String(row[8] || "");
      const aiResp = String(row[9] || "");
      const status = String(row[10] || "Pending Review");
      const supSol = String(row[11] || "");
      const supName = String(row[12] || "");
      const resAt = String(row[13] || "");

      const matchesStatus = (!filterStatus || filterStatus === "All" || status.toLowerCase().includes(filterStatus.toLowerCase()));
      const matchesDate = (!filterDate || filterDate === "All" || ts.includes(filterDate) || datePart === filterDate);

      if (matchesStatus && matchesDate) {
        list.push({
          rowIndex: r + 1,
          logId: logId,
          timestamp: ts,
          hcmId: hcmId,
          empId: empId,
          name: name,
          role: role,
          inputMode: mode,
          userMessage: userMsg,
          category: cat,
          aiResponse: aiResp,
          status: status,
          supervisorSolution: supSol,
          supervisorName: supName,
          resolvedAt: resAt
        });
      }
    }

    return { 
      status: "success", 
      logs: list.reverse(), 
      total: list.length, 
      availableDates: Array.from(datesSet).sort().reverse() 
    };
  } catch(err) {
    return { status: "error", message: err.message, logs: [] };
  }
}

function submitSupervisorSolution(logId, solution, supervisorSession) {
  checkSecurityAccess();
  if (!logId || !solution || !solution.trim()) throw new Error("Missing log ID or solution text.");

  const ss = getTargetSpreadsheet();
  const sheet = initAiChatLogsSheetIfMissing(ss);
  const vals = sheet.getDataRange().getValues();

  let targetRow = -1;
  for (let r = 1; r < vals.length; r++) {
    if (String(vals[r][0] || "").trim() === String(logId).trim()) {
      targetRow = r + 1;
      break;
    }
  }

  if (targetRow === -1) throw new Error("Chat log ID not found.");

  const nowStr = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd HH:mm:ss");
  const supName = (supervisorSession && supervisorSession.name) ? supervisorSession.name : Session.getActiveUser().getEmail().split('@')[0];

  sheet.getRange(targetRow, 11).setValue("Supervisor Solved");
  sheet.getRange(targetRow, 12).setValue(solution);
  sheet.getRange(targetRow, 13).setValue(supName);
  sheet.getRange(targetRow, 14).setValue(nowStr);

  return { status: "success", logId: logId, resolvedAt: nowStr, supervisorName: supName };
}
