import {summarize} from './finance.mjs'
import {transactionsInPeriod} from './periods.mjs'

/**
 * Build the all-time account balances and the period-filtered activity.
 *
 * The current balance and account balances always include every transaction,
 * while income, expense, categories and the journal only include transactions
 * inside the selected period. Transfers affect balances but never income,
 * expense or category totals.
 *
 * @param {Array<{id: string, opening: number}>} accounts
 * @param {Array<{date: string, type: string, amount: number}>} transactions
 * @param {{start: string, end: string}} period
 */
export function buildReport(accounts, transactions, period) {
  const allTime = summarize(accounts, transactions)
  const periodTransactions = transactionsInPeriod(transactions, period)
  const periodSummary = summarize(accounts, periodTransactions)

  return {
    allTime: {
      balances: allTime.balances,
      total: allTime.total,
    },
    period: {
      income: periodSummary.income,
      expense: periodSummary.expense,
      categories: periodSummary.categories,
      transactions: periodTransactions,
    },
  }
}
