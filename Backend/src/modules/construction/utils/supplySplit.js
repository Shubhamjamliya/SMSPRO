/**
 * Dividing a job's money between the contractor and company-supplied material.
 * Pure: no database. Only jobs WITH company material carry a split; everywhere else the
 * contractor's part is simply the whole amount, exactly as before this existed.
 */
const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

const has = (value) => value !== null && value !== undefined;

/**
 * The contractor's part of each stage. Worked out on running totals, so the parts always add
 * up to exactly `contractorValue` however the percentages round.
 */
export const splitStageAmounts = (amounts, contractorValue, total) => {
  let running = 0;
  let given = 0;
  return amounts.map((amount, index) => {
    running = round2(running + amount);
    const upTo = index === amounts.length - 1 ? contractorValue : round2((contractorValue * running) / total);
    const part = round2(upTo - given);
    given = upTo;
    return part;
  });
};

/** What a stage is worth to the contractor, before commission and retention. */
export const contractorAmountOf = (stage) => {
  const amount = round2(stage?.amount);
  return has(stage?.contractorAmount) ? Math.min(round2(stage.contractorAmount), amount) : amount;
};

/** The company material inside a stage's amount. */
export const companyMaterialOf = (stage) => round2(round2(stage?.amount) - contractorAmountOf(stage));

/** What the whole job is worth to the contractor. */
export const contractorValueOf = (project) => (
  has(project?.contractorValue) ? round2(project.contractorValue) : round2(project?.agreedValue)
);

/**
 * A quotation as its contractor may see it. Company lines keep what and how many; what the
 * customer pays for them is removed unless the quotation was made with that switched on.
 */
export const contractorSideOf = (contract) => {
  if (!contract || !has(contract.contractorValue) || contract.supply?.contractorSeesCompanyPrices) return contract;
  const stages = (contract.stages || []).map((s) => ({ ...s, amount: contractorAmountOf(s) }));
  return {
    ...contract,
    price: contract.contractorValue,
    stages,
    advanceAmount: round2(stages.filter((s) => s.isAdvance).reduce((sum, s) => sum + s.amount, 0)),
    lineItems: (contract.lineItems || []).map((line) => (
      line.suppliedBy === 'company' ? { ...line, rate: null, amount: null } : line
    )),
  };
};

/** What the contractor has been paid on a released stage. The stage's released amount also holds company material. */
export const paidToContractorOf = (stage) => (
  Number(stage?.payoutAmount) > 0
    ? round2(stage.payoutAmount)
    : round2((Number(stage?.releasedAmount) || 0) - (Number(stage?.companyMaterialAmount) || 0))
);

/** A stage in the contractor's own amounts. Stages without a split come back untouched. */
export const stageForContractor = (stage) => {
  if (!stage || !has(stage.contractorAmount)) return stage;
  const { contractorAmount, companyMaterialAmount, ...rest } = stage;
  const amount = contractorAmountOf(stage);
  return {
    ...rest,
    amount,
    taxAmount: stage.amount > 0 ? round2(((stage.taxAmount || 0) * amount) / stage.amount) : 0,
    releasedAmount: round2((stage.releasedAmount || 0) - (companyMaterialAmount || 0)),
  };
};

/**
 * A project in the contractor's own amounts: their value, and their part of what the customer
 * has paid in. The customer's payment plan and totals are left out.
 */
export const projectForContractor = (project) => {
  if (!project || !has(project.contractorValue)) return project;
  const {
    contractorValue, companyMaterialValue, companyMaterialReleased, materialKeptOnCancel, supplyVersion, supply,
    paymentPlan, paymentSchedule, cashFundedAmount, cashReleasedAmount, cashRefundedAmount,
    ...rest
  } = project;
  const ratio = project.agreedValue > 0 ? contractorValue / project.agreedValue : 0;
  const fundedAmount = round2((project.fundedAmount || 0) * ratio);
  const refundedAmount = round2((project.refundedAmount || 0) * ratio);
  const releasedAmount = Math.max(0, round2((project.releasedAmount || 0) - (companyMaterialReleased || 0)));
  return {
    ...rest,
    agreedValue: round2(contractorValue),
    fundedAmount,
    refundedAmount,
    releasedAmount,
    heldAmount: Math.max(0, round2(fundedAmount - releasedAmount - refundedAmount)),
    outstandingToFund: Math.max(0, round2(contractorValue - fundedAmount)),
    /** The screens say "your part": the company supplies material on this job. */
    companySupplies: true,
  };
};

/** The customer is never told how their money is shared between the contractor and the company. */
export const stageForCustomer = (stage) => {
  if (!stage || !has(stage.contractorAmount)) return stage;
  const { contractorAmount, companyMaterialAmount, payoutAmount, commissionAmount, retainedAmount, ...rest } = stage;
  return rest;
};

export const projectForCustomer = (project) => {
  if (!project || !has(project.contractorValue)) return project;
  const {
    contractorValue, companyMaterialValue, companyMaterialReleased, materialKeptOnCancel, supplyVersion, supply, commission, contractorPaidAmount, ...rest
  } = project;
  return rest;
};
