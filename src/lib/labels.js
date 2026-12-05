const STATUS = {
  draft: ["草稿", "draft"],
  "spec-ready": ["规格已确认", "spec-ready"],
  implementing: ["实现中", "implementing"],
  verifying: ["待验收", "verifying"],
  verified: ["已验收", "verified"],
  archived: ["已归档", "archived"],
};

const GATE = {
  spec: ["规格门禁", "spec"],
  verified: ["验收门禁", "verified"],
};

const GATE_STATUS = {
  approved: ["已通过", "approved"],
  pending: ["待确认", "pending"],
  stale: ["已过期", "stale"],
  rejected: ["已驳回", "rejected"],
};

const CHECK = {
  build: ["构建", "build"],
  typecheck: ["类型检查", "typecheck"],
  lint: ["静态检查", "lint"],
  test: ["测试", "test"],
};

const NEXT_SKILL = {
  spec: ["编写规格", "spec"],
  implement: ["实现", "implement"],
  check: ["检查与验收", "check"],
  archive: ["归档", "archive"],
};

function pair(value, table) {
  const entry = table[value];
  if (!entry) return String(value ?? "");
  return `${entry[0]}（${entry[1]}）`;
}

export function bi(zh, en) {
  return `${zh}（${en}）`;
}

export function statusBi(value) {
  return pair(value, STATUS);
}

export function gateBi(value) {
  return pair(value, GATE);
}

export function gateStatusBi(value) {
  return pair(value, GATE_STATUS);
}

export function checkBi(value) {
  return pair(value, CHECK);
}

export function checkResultBi(exitCode) {
  return exitCode === 0 ? "通过（PASS）" : `失败（FAIL，exit ${exitCode}）`;
}

export function nextSkillBi(value) {
  return pair(value, NEXT_SKILL);
}

export function artifactBi(state) {
  if (state === "yes") return "有（yes）";
  if (state === "no") return "无（no）";
  return String(state ?? "");
}

export function levelBi(level) {
  return {
    PASS: "通过（PASS）",
    WARN: "警告（WARN）",
    FAIL: "失败（FAIL）",
  }[level] || String(level ?? "");
}

export function classificationBi(value) {
  return {
    pass: "通过（pass）",
    "pre-existing": "既有失败（pre-existing）",
    unrelated: "无关失败（unrelated）",
    new: "本次引入（new）",
    unknown: "待确认（unknown）",
  }[value] || String(value ?? "");
}
