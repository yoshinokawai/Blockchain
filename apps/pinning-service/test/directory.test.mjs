import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DirectoryManager, validateSignatureCode } from "../dist/directory.js";
import { IpfsPinStore } from "../dist/pin-store.js";

test("validateSignatureCode enforces >= 2 letters and >= 2 digits (e.g. a1b1, bk24)", () => {
  assert.equal(validateSignatureCode("a1b1").valid, true);
  assert.equal(validateSignatureCode("BK24").normalized, "bk24");
  assert.equal(validateSignatureCode("uni2026").valid, true);

  assert.equal(validateSignatureCode("abcd").valid, false);
  assert.equal(validateSignatureCode("1234").valid, false);
  assert.equal(validateSignatureCode("a1b").valid, false);
  assert.equal(validateSignatureCode("ab-12").valid, false);
});

test("DirectoryManager hides secret signatureCode in public responses and allows adding new universities", async () => {
  const manager = new DirectoryManager(31337);
  const initial = manager.listInstitutions();
  assert.equal(initial.length, 4);
  assert.deepEqual(
    initial.map((i) => i.id),
    ["uni-1", "uni-2", "uni-3", "uni-4"]
  );
  // Secret signatureCode MUST NOT leak in public listing
  for (const uni of initial) {
    assert.equal("signatureCode" in uni, false);
    assert.equal(uni.hasSignatureCode, true);
  }

  // Add 5th university
  const added = await manager.addInstitution({
    name: "Đại học Quốc gia TP.HCM",
    signatureCode: "A1B1"
  });
  assert.equal(added.id, "uni-5");
  assert.equal("signatureCode" in added, false);
  assert.equal(manager.listInstitutions().length, 5);

  // Reject duplicate code
  await assert.rejects(
    async () =>
      manager.addInstitution({
        name: "Trường giả mạo",
        signatureCode: "bk24"
      }),
    /đã được sử dụng/
  );

  // Reject invalid code
  await assert.rejects(
    async () =>
      manager.addInstitution({
        name: "Trường sai mã",
        signatureCode: "abcd"
      }),
    /ít nhất 2 chữ cái và 2 chữ số/
  );
});

test("DirectoryManager enforces secret signatureCode without leaking it on error and filters students", async () => {
  const manager = new DirectoryManager(31337);

  // Wrong confirmation signatureCode -> rejected and MUST NOT leak real code "bk24"
  await assert.rejects(
    async () =>
      manager.issueStudentCredential({
        institutionId: "uni-1",
        confirmSignatureCode: "cn26",
        studentId: "1000",
        fullName: "Nguyễn Minh An",
        major: "Khoa học Máy tính",
        graduationYear: 2026
      }),
    (err) => {
      assert.match(err.message, /không chính xác/);
      assert.equal(err.message.includes("bk24"), false);
      return true;
    }
  );

  // Valid issuance for uni-1 & uni-2
  const s1 = await manager.issueStudentCredential({
    institutionId: "uni-1",
    confirmSignatureCode: "bk24",
    studentId: "1000",
    fullName: "Nguyễn Minh An",
    major: "Khoa học Máy tính",
    graduationYear: 2026
  });
  const s2 = await manager.issueStudentCredential({
    institutionId: "uni-2",
    confirmSignatureCode: "cn26",
    studentId: "1003",
    fullName: "Phạm Quốc Huy",
    major: "Trí tuệ Nhân tạo",
    graduationYear: 2026
  });

  assert.equal(s1.studentId, "1000");
  assert.equal(s2.studentId, "1003");
  assert.equal("institutionCode" in s1, false);
  assert.equal(manager.getNextSuggestedStudentId(), "1004");

  // Filter by university
  assert.equal(manager.listStudents({ institutionId: "uni-1" }).length, 1);
  assert.equal(manager.listStudents({ institutionId: "uni-2" }).length, 1);

  // Search by Vietnamese name (diacritic-insensitive) or studentId
  assert.equal(manager.listStudents({ institutionId: "uni-1", query: "minh an" }).length, 1);
  assert.equal(manager.listStudents({ institutionId: "uni-2", query: "1003" }).length, 1);
  assert.equal(manager.listStudents({ institutionId: "uni-1", query: "1003" }).length, 0);
});

test("DirectoryManager and IpfsPinStore persist universities, students, and pins across restarts", async () => {
  const dir = mkdtempSync(join(tmpdir(), "ed-blockchain-persist-"));
  try {
    const dirFile = join(dir, "directory-store.json");
    const ipfsFile = join(dir, "ipfs-store.json");

    // Session 1: add 5th university, issue student, pin IPFS JSON
    const m1 = new DirectoryManager(31337, undefined, dirFile);
    const addedUni = await m1.addInstitution({ name: "ĐH Bền Vững", signatureCode: "bv26" });
    await m1.issueStudentCredential({
      institutionId: addedUni.id,
      confirmSignatureCode: "bv26",
      studentId: "1099",
      fullName: "Lê Bền Vững",
      major: "Blockchain",
      graduationYear: 2026
    });
    const p1 = new IpfsPinStore(undefined, "http://localhost:4000/ipfs", ipfsFile);
    const pinned = await p1.pinJson({ jwt: "demo.jwt.token" }, "persist-vc");

    // Session 2: fresh instances simulating full server restart
    const m2 = new DirectoryManager(31337, undefined, dirFile);
    assert.equal(m2.listInstitutions().length, 5);
    const students = m2.listStudents({ institutionId: addedUni.id });
    assert.equal(students.length, 1);
    assert.equal(students[0].studentId, "1099");

    const p2 = new IpfsPinStore(undefined, "http://localhost:4000/ipfs", ipfsFile);
    const loaded = await p2.fetchJson(pinned.cid);
    assert.deepEqual(loaded, { jwt: "demo.jwt.token" });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("DirectoryManager supports atomic reissue, revoke, and ERC-4337 Social Recovery", async () => {
  const manager = new DirectoryManager(31337);
  const s1 = await manager.issueStudentCredential({
    institutionId: "uni-1",
    confirmSignatureCode: "bk24",
    studentId: "1000",
    fullName: "Nguyễn Minh An",
    major: "Khoa học Máy tính",
    graduationYear: 2026
  });

  // 1. Atomic reissue (lost EOA wallet)
  const reissued = await manager.reissueStudentCredential({
    tokenId: s1.tokenId,
    confirmSignatureCode: "bk24",
    reason: "LOST_WALLET"
  });
  assert.equal(reissued.oldStudent.status, "REVOKED");
  assert.equal(reissued.oldStudent.reissuedToTokenId, reissued.newStudent.tokenId);
  assert.equal(reissued.newStudent.status, "ACTIVE");
  assert.notEqual(reissued.newStudent.holderAddress, s1.holderAddress);

  // 2. Upgrade to ERC-4337 Smart Account & Social Recovery keeps SAME tokenId and SAME address
  const upgraded = await manager.enableSmartAccountForStudent({
    tokenId: reissued.newStudent.tokenId
  });
  assert.equal(upgraded.newStudent.walletType, "ERC4337_SMART_ACCOUNT");
  assert.equal(upgraded.newStudent.smartAccount?.guardians.length, 3);

  const recovered = await manager.executeSocialRecoveryForStudent({
    tokenId: upgraded.newStudent.tokenId
  });
  assert.equal(recovered.student.tokenId, upgraded.newStudent.tokenId);
  assert.equal(recovered.student.holderAddress, upgraded.newStudent.holderAddress);
  assert.notEqual(recovered.newOwner, recovered.previousOwner);
  assert.equal(recovered.student.smartAccount?.recoveryCount, 1);

  // 3. Revoke with wrong code -> rejected
  await assert.rejects(
    async () =>
      manager.revokeStudentCredential({
        tokenId: recovered.student.tokenId,
        confirmSignatureCode: "cn26"
      }),
    /không chính xác/
  );

  // 4. Revoke with valid code -> REVOKED
  const revoked = await manager.revokeStudentCredential({
    tokenId: recovered.student.tokenId,
    confirmSignatureCode: "bk24",
    reason: "ACADEMIC_REVIEW"
  });
  assert.equal(revoked.student.status, "REVOKED");
  assert.equal(manager.listStudents({ institutionId: "uni-1" }).length, 0);
  assert.equal(manager.listStudents({ institutionId: "uni-1", includeRevoked: true }).length, 3);
});
