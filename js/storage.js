/**
 * 대구광역시 보건환경연구원 약품화학과 - 위수탁계약서 자동 생성 및 관리 시스템
 * 데이터 스토리지 및 영속성 관리 모듈 (Storage.js)
 */

(function (window) {
  'use strict';

  const STORAGE_KEYS = {
    APPLICATIONS: 'dghe_contract_applications',
    ADMIN_CONFIG: 'dghe_admin_config',
    AUDIT_LOGS: 'dghe_audit_logs',
    SERIAL_SEQUENCE: 'dghe_serial_sequence'
  };

  // SHA-256 해시 함수 (Web Crypto API)
  async function sha256(message) {
    const msgBuffer = new TextEncoder().encode(message);
    const hashBuffer = await crypto.subtle.digest('SHA-256', msgBuffer);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
  }

  // 초기 관리자 기본 설정
  const DEFAULT_ADMIN = {
    username: 'admin',
    passwordHash: '8c6976e5b5410415bde908bd4dee15dfb167a9c873fc4bb8a81f6f2ab448a918', // 'admin'의 sha-256
    isFirstLogin: true,
    failCount: 0,
    lockedUntil: null,
    masterPasswordHint: '관리자 마스터 키',
    sealCoords: {
      med: { x: 440, y: 730, w: 75, h: 75 },
      cos: { x: 440, y: 730, w: 75, h: 75 }
    },
    signCoords: {
      med: { x: 440, y: 810, w: 65, h: 65 },
      cos: { x: 440, y: 810, w: 65, h: 65 }
    },
    institutionSealData: null // 업로드된 직인 이미지 (Base64)
  };

  const Storage = {
    // -------------------------------------------------------------
    // 관리자 계정 & 보안 관련
    // -------------------------------------------------------------
    getAdminConfig: function () {
      const data = localStorage.getItem(STORAGE_KEYS.ADMIN_CONFIG);
      if (!data) {
        localStorage.setItem(STORAGE_KEYS.ADMIN_CONFIG, JSON.stringify(DEFAULT_ADMIN));
        return { ...DEFAULT_ADMIN };
      }
      try {
        return JSON.parse(data);
      } catch (e) {
        return { ...DEFAULT_ADMIN };
      }
    },

    saveAdminConfig: function (config) {
      localStorage.setItem(STORAGE_KEYS.ADMIN_CONFIG, JSON.stringify(config));
    },

    // 로그인 검증
    verifyAdminLogin: async function (username, password) {
      const config = this.getAdminConfig();
      const now = Date.now();

      // 계정 잠금 여부 확인 (5회 실패 시 10분 잠금)
      if (config.lockedUntil && config.lockedUntil > now) {
        const remainingMinutes = Math.ceil((config.lockedUntil - now) / 60000);
        return {
          success: false,
          locked: true,
          message: `비밀번호 5회 오류로 계정이 잠금되었습니다. ${remainingMinutes}분 후 다시 시도해주세요.`
        };
      }

      const inputHash = await sha256(password);
      if (username === config.username && inputHash === config.passwordHash) {
        // 성공 시 실패 카운트 초기화
        config.failCount = 0;
        config.lockedUntil = null;
        this.saveAdminConfig(config);
        this.addAuditLog('LOGIN_SUCCESS', `관리자(${username}) 로그인 성공`, username);
        return {
          success: true,
          isFirstLogin: config.isFirstLogin
        };
      } else {
        // 실패 카운트 증가
        config.failCount = (config.failCount || 0) + 1;
        if (config.failCount >= 5) {
          config.lockedUntil = now + (10 * 60 * 1000); // 10분 잠금
          this.saveAdminConfig(config);
          this.addAuditLog('ACCOUNT_LOCKED', `비밀번호 5회 오류로 계정 10분 잠금 처리됨`, username);
          return {
            success: false,
            locked: true,
            message: '비밀번호 5회 연속 오류로 계정이 10분간 잠금되었습니다.'
          };
        } else {
          this.saveAdminConfig(config);
          this.addAuditLog('LOGIN_FAILED', `로그인 실패 (${config.failCount}/5회)`, username);
          return {
            success: false,
            locked: false,
            message: `아이디 또는 비밀번호가 올바르지 않습니다. (연속 실패: ${config.failCount}/5회)`
          };
        }
      }
    },

    // 관리자 비밀번호 변경 (영문, 숫자, 특수문자 조합 강제)
    changeAdminPassword: async function (oldPassword, newPassword) {
      const config = this.getAdminConfig();
      const oldHash = await sha256(oldPassword);

      if (oldHash !== config.passwordHash) {
        return { success: false, message: '현재 비밀번호가 일치하지 않습니다.' };
      }

      // 비밀번호 정책 검증 (영문, 숫자, 특수문자 각 1개 이상 포함, 8자리 이상)
      const pwRegex = /^(?=.*[A-Za-z])(?=.*\d)(?=.*[@$!%*#?&^])[A-Za-z\d@$!%*#?&^]{8,}$/;
      if (!pwRegex.test(newPassword)) {
        return {
          success: false,
          message: '비밀번호는 영문자, 숫자, 특수문자(@$!%*#?&^)를 포함하여 8자 이상이어야 합니다.'
        };
      }

      config.passwordHash = await sha256(newPassword);
      config.isFirstLogin = false;
      this.saveAdminConfig(config);
      this.addAuditLog('PASSWORD_CHANGED', '관리자 비밀번호가 안전하게 변경되었습니다.', config.username);
      return { success: true, message: '비밀번호가 성공적으로 변경되었습니다.' };
    },

    // -------------------------------------------------------------
    // 계약 신청서 (Applications) 관리
    // -------------------------------------------------------------
    getApplications: function () {
      const data = localStorage.getItem(STORAGE_KEYS.APPLICATIONS);
      if (!data) {
        // 초기 테스트용 샘플 데이터 제공
        const sampleList = [
          {
            id: 'APP-2026-MED-001',
            contractType: 'MED',
            companyName: '(주)대구팜바이오',
            repName: '김대구',
            phoneOffice: '053-760-1234',
            phoneMobile: '010-1234-5678',
            bizRegNumber: '502-81-12345',
            baseAddress: '대구광역시 수성구 고모로 136',
            detailAddress: '대구바이오벤처센터 3층',
            buildingFloor: '302호',
            fullAddress: '대구광역시 수성구 고모로 136 대구바이오벤처센터 3층 302호',
            bizRegDocFile: { name: '사업자등록증_대구팜바이오.pdf', type: 'application/pdf', data: 'data:text/plain;base64,VGVzdERvYw==' },
            sealImage: '',
            status: 'APPROVED',
            serialNumber: 'DGHE-MED-2026-0001',
            submittedAt: '2026-10-15T09:30:00.000Z',
            reviewedAt: '2026-10-15T14:20:00.000Z',
            rejectReason: '',
            contractStartDate: '2026.10.15',
            contractEndDate: '2027.10.14'
          },
          {
            id: 'APP-2026-COS-002',
            contractType: 'COS',
            companyName: '수성화장품연구소',
            repName: '이수성',
            phoneOffice: '053-755-8899',
            phoneMobile: '010-9876-5432',
            bizRegNumber: '504-82-67890',
            baseAddress: '대구광역시 수성구 들안로 200',
            detailAddress: '수성코스메틱빌딩',
            buildingFloor: '2층',
            fullAddress: '대구광역시 수성구 들안로 200 수성코스메틱빌딩 2층',
            bizRegDocFile: { name: '사업자등록증_수성화장품.pdf', type: 'application/pdf', data: 'data:text/plain;base64,VGVzdERvYw==' },
            sealImage: '',
            status: 'REJECTED',
            serialNumber: null,
            submittedAt: '2026-10-16T08:15:00.000Z',
            reviewedAt: '2026-10-16T09:10:00.000Z',
            rejectReason: '첨부하신 사업자등록증 상의 업태/종목에 화장품책임판매업 또는 제조업 표기가 확인되지 않아 반려합니다. 보완 서류를 첨부하여 재신청 바랍니다.',
            contractStartDate: '2026.10.16',
            contractEndDate: '2027.10.15'
          },
          {
            id: 'APP-2026-MED-003',
            contractType: 'MED',
            companyName: '영남생명약품(주)',
            repName: '박영남',
            phoneOffice: '053-420-5566',
            phoneMobile: '010-3344-7788',
            bizRegNumber: '514-85-99881',
            baseAddress: '대구광역시 북구 연암로 40',
            detailAddress: '대구제약협동화단지 1동',
            buildingFloor: '101호',
            fullAddress: '대구광역시 북구 연암로 40 대구제약협동화단지 1동 101호',
            bizRegDocFile: { name: '사업자등록증_영남생명약품.png', type: 'image/png', data: 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100"><rect width="200" height="100" fill="%23f1f5f9"/><text x="20" y="55" font-family="sans-serif" font-size="14" fill="%231e40af">사업자등록증 사본</text></svg>' },
            sealImage: '',
            status: 'PENDING',
            serialNumber: null,
            submittedAt: '2026-10-16T10:10:00.000Z',
            reviewedAt: null,
            rejectReason: '',
            contractStartDate: '2026.10.16',
            contractEndDate: '2027.10.15'
          }
        ];
        localStorage.setItem(STORAGE_KEYS.APPLICATIONS, JSON.stringify(sampleList));
        return sampleList;
      }
      try {
        return JSON.parse(data);
      } catch (e) {
        return [];
      }
    },

    saveApplications: function (list) {
      localStorage.setItem(STORAGE_KEYS.APPLICATIONS, JSON.stringify(list));
    },

    getApplicationById: function (id) {
      const list = this.getApplications();
      return list.find(app => app.id === id) || null;
    },

    // 신청서 등록 또는 갱신
    submitApplication: function (appData) {
      const list = this.getApplications();
      const now = new Date();
      
      const newApp = {
        id: appData.id || 'APP-' + now.getTime().toString(36).toUpperCase() + '-' + Math.floor(Math.random() * 1000),
        contractType: appData.contractType, // 'MED' (의약품) or 'COS' (화장품)
        repName: appData.repName,
        companyName: appData.companyName,
        phoneOffice: appData.phoneOffice,
        phoneMobile: appData.phoneMobile,
        bizRegNumber: appData.bizRegNumber, // 000-00-00000
        baseAddress: appData.baseAddress,
        detailAddress: appData.detailAddress,
        buildingFloor: appData.buildingFloor || '',
        fullAddress: `${appData.baseAddress} ${appData.detailAddress} ${appData.buildingFloor}`.trim(),
        bizRegDocFile: appData.bizRegDocFile || null, // Base64 or object
        sealImage: appData.sealImage || null,         // Base64
        extraDocFile: appData.extraDocFile || null,
        status: 'PENDING', // PENDING(심사대기), APPROVED(승인), REJECTED(반려)
        rejectReason: '',
        serialNumber: null, // DGHE-MED-2026-0001
        submittedAt: appData.submittedAt || now.toISOString(),
        reviewedAt: null,
        contractStartDate: appData.contractStartDate || this.formatDate(now),
        contractEndDate: appData.contractEndDate || this.calculateEndDate(now)
      };

      // 기존 신청 건(재신청)이면 업데이트, 신규면 push
      const existingIdx = list.findIndex(a => a.id === newApp.id);
      if (existingIdx >= 0) {
        list[existingIdx] = newApp;
      } else {
        list.unshift(newApp);
      }

      this.saveApplications(list);
      this.addAuditLog('APPLICATION_SUBMITTED', `계약 신청 접수: [${newApp.contractType === 'MED' ? '의약품' : '화장품'}] ${newApp.companyName} (${newApp.repName})`, newApp.repName);
      return newApp;
    },

    // 승인 처리 (문서 진위확인용 일련번호 자동 각인)
    approveApplication: function (appId) {
      const list = this.getApplications();
      const app = list.find(a => a.id === appId);
      if (!app) return { success: false, message: '신청 내역을 찾을 수 없습니다.' };

      if (app.status === 'APPROVED') {
        return { success: false, message: '이미 승인된 건입니다.' };
      }

      // 일련번호 생성: DGHE-[MED/COS]-[YYYY]-[0001]
      const serial = this.generateSerialNumber(app.contractType);
      const now = new Date();

      app.status = 'APPROVED';
      app.serialNumber = serial;
      app.reviewedAt = now.toISOString();
      app.rejectReason = '';

      this.saveApplications(list);
      this.addAuditLog('APPLICATION_APPROVED', `계약서 승인 완료: ${app.companyName} / 일련번호 [${serial}]`, 'admin');
      return { success: true, application: app };
    },

    // 반려 처리
    rejectApplication: function (appId, reason) {
      const list = this.getApplications();
      const app = list.find(a => a.id === appId);
      if (!app) return { success: false, message: '신청 내역을 찾을 수 없습니다.' };

      app.status = 'REJECTED';
      app.rejectReason = reason || '제출 서류 또는 입력 정보가 미비하여 반려되었습니다.';
      app.reviewedAt = new Date().toISOString();

      this.saveApplications(list);
      this.addAuditLog('APPLICATION_REJECTED', `계약 신청 반려: ${app.companyName} (사유: ${app.rejectReason})`, 'admin');
      return { success: true, application: app };
    },

    // 일련번호 자동 생성: [DGHE]-[계약유형]-[연도]-[일련번호]
    generateSerialNumber: function (contractType) {
      const year = new Date().getFullYear();
      const typeCode = contractType === 'COS' ? 'COS' : 'MED';
      const key = `${year}_${typeCode}`;

      let seqMap = {};
      const raw = localStorage.getItem(STORAGE_KEYS.SERIAL_SEQUENCE);
      if (raw) {
        try { seqMap = JSON.parse(raw); } catch (e) { seqMap = {}; }
      }

      const nextNum = (seqMap[key] || 0) + 1;
      seqMap[key] = nextNum;
      localStorage.setItem(STORAGE_KEYS.SERIAL_SEQUENCE, JSON.stringify(seqMap));

      const numStr = String(nextNum).padStart(4, '0');
      return `DGHE-${typeCode}-${year}-${numStr}`;
    },

    // 조회 (사업자번호 + 휴대폰번호)
    findApplication: function (bizRegNumber, phoneMobile) {
      const cleanBiz = (bizRegNumber || '').replace(/[^0-9]/g, '');
      const cleanPhone = (phoneMobile || '').replace(/[^0-9]/g, '');
      const list = this.getApplications();

      return list.find(a => {
        const aBiz = (a.bizRegNumber || '').replace(/[^0-9]/g, '');
        const aPhone = (a.phoneMobile || '').replace(/[^0-9]/g, '');
        return aBiz === cleanBiz && aPhone === cleanPhone;
      }) || null;
    },

    // -------------------------------------------------------------
    // 감사 로그 (Audit Logs)
    // -------------------------------------------------------------
    getAuditLogs: function () {
      const data = localStorage.getItem(STORAGE_KEYS.AUDIT_LOGS);
      if (!data) return [];
      try {
        return JSON.parse(data);
      } catch (e) {
        return [];
      }
    },

    addAuditLog: function (action, details, actor) {
      const logs = this.getAuditLogs();
      logs.unshift({
        id: 'LOG-' + Date.now(),
        action: action,
        details: details,
        actor: actor || 'system',
        timestamp: new Date().toISOString()
      });
      // 최대 500개 유지
      if (logs.length > 500) logs.pop();
      localStorage.setItem(STORAGE_KEYS.AUDIT_LOGS, JSON.stringify(logs));
    },

    // -------------------------------------------------------------
    // 날짜 헬퍼
    // -------------------------------------------------------------
    formatDate: function (date) {
      const d = new Date(date);
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${y}.${m}.${day}`;
    },

    // 1년 후 - 1일 계산 (당일~1년)
    calculateEndDate: function (startDate) {
      const d = new Date(startDate);
      d.setFullYear(d.getFullYear() + 1);
      d.setDate(d.getDate() - 1);
      return this.formatDate(d);
    }
  };

  window.DGHEStorage = Storage;
})(window);
