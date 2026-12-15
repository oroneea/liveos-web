/**
 * Summarize account activity.
 *
 * All monetary values are integer tetri. The supplied transactions are assumed
 * to contain posted records only.
 *
 * @param {Array<{id: string, opening: number}>} accounts
 * @param {Array<{
 *   type: "income" | "expense" | "transfer",
 *   from?: string,
 *   to?: string,
 *   amount: number,
 *   category?: string,
 *   date: string
 * }>} transactions
 * @returns {{
 *   balances: Record<string, number>,
 *   total: number,
 *   income: number,
 *   expense: number,
 *   categories: Record<string, number>
 * }}
 */
export function summarize(accounts, transactions) {
  if (!Array.isArray(accounts)) {
    throw new TypeError("accounts must be an array");
  }
  if (!Array.isArray(transactions)) {
    throw new TypeError("transactions must be an array");
  }

  const balances = new Map();

  for (let index = 0; index < accounts.length; index += 1) {
    const account = accounts[index];
    if (!isObject(account)) {
      throw new TypeError(`accounts[${index}] must be an object`);
    }

    const { id, opening } = account;
    if (typeof id !== "string" || id.trim().length === 0) {
      throw new TypeError(`accounts[${index}].id must be a non-empty string`);
    }
    if (balances.has(id)) {
      throw new Error(`duplicate account id: ${id}`);
    }

    const normalizedOpening = validateInteger(
      opening,
      `accounts[${index}].opening`,
    );
    balances.set(id, normalizedOpening === 0 ? 0 : normalizedOpening);
  }

  const expenseCategories = new Map();
  let income = 0;
  let expense = 0;

  for (let index = 0; index < transactions.length; index += 1) {
    const transaction = transactions[index];
    const label = `transactions[${index}]`;

    if (!isObject(transaction)) {
      throw new TypeError(`${label} must be an object`);
    }

    const { type, from, to, amount, category, date } = transaction;

    if (type !== "income" && type !== "expense" && type !== "transfer") {
      throw new TypeError(
        `${label}.type must be "income", "expense", or "transfer"`,
      );
    }

    const transactionAmount = validateInteger(amount, `${label}.amount`);
    if (transactionAmount <= 0) {
      throw new RangeError(`${label}.amount must be a positive integer`);
    }

    validateIsoDate(date, `${label}.date`);

    if (type === "income") {
      const destination = requireAccount(balances, to, `${label}.to`);

      balances.set(
        destination,
        addInteger(
          balances.get(destination),
          transactionAmount,
          `${label} balance`,
        ),
      );
      income = addInteger(income, transactionAmount, "income total");
    } else if (type === "expense") {
      const source = requireAccount(balances, from, `${label}.from`);

      if (typeof category !== "string" || category.trim().length === 0) {
        throw new TypeError(`${label}.category must be a non-empty string`);
      }

      balances.set(
        source,
        addInteger(
          balances.get(source),
          -transactionAmount,
          `${label} balance`,
        ),
      );
      expense = addInteger(expense, transactionAmount, "expense total");
      expenseCategories.set(
        category,
        addInteger(
          expenseCategories.get(category) ?? 0,
          transactionAmount,
          `${label} category total`,
        ),
      );
    } else {
      const source = requireAccount(balances, from, `${label}.from`);
      const destination = requireAccount(balances, to, `${label}.to`);

      if (source === destination) {
        throw new RangeError(`${label} transfer must use two distinct accounts`);
      }

      balances.set(
        source,
        addInteger(
          balances.get(source),
          -transactionAmount,
          `${label} source balance`,
        ),
      );
      balances.set(
        destination,
        addInteger(
          balances.get(destination),
          transactionAmount,
          `${label} destination balance`,
        ),
      );
    }
  }

  let total = 0;
  for (const balance of balances.values()) {
    total = addInteger(total, balance, "total balance");
  }

  return {
    balances: Object.fromEntries(balances),
    total,
    income,
    expense,
    categories: Object.fromEntries(expenseCategories),
  };
}

function isObject(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function validateInteger(value, label) {
  if (typeof value !== "number") {
    throw new TypeError(`${label} must be an integer`);
  }
  if (!Number.isSafeInteger(value)) {
    throw new RangeError(`${label} must be a safe integer`);
  }
  return value;
}

function addInteger(left, right, label) {
  const result = left + right;
  if (!Number.isSafeInteger(result)) {
    throw new RangeError(`${label} exceeds the safe integer range`);
  }
  return result;
}

function requireAccount(balances, id, label) {
  if (typeof id !== "string" || !balances.has(id)) {
    throw new RangeError(`${label} must reference an existing account`);
  }
  return id;
}

function validateIsoDate(value, label) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new RangeError(`${label} must be an ISO date (YYYY-MM-DD)`);
  }

  const year = Number(value.slice(0, 4));
  const month = Number(value.slice(5, 7));
  const day = Number(value.slice(8, 10));

  if (month < 1 || month > 12) {
    throw new RangeError(`${label} is not a valid calendar date`);
  }

  const isLeapYear =
    year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const daysInMonth = [
    31,
    isLeapYear ? 29 : 28,
    31,
    30,
    31,
    30,
    31,
    31,
    30,
    31,
    30,
    31,
  ];

  if (day < 1 || day > daysInMonth[month - 1]) {
    throw new RangeError(`${label} is not a valid calendar date`);
  }
}
