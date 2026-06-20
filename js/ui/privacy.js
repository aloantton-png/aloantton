/**
 * privacy.js — Capa 2: analytics stub (inactive)
 * recoleccionDatosActiva = false — nothing is sent anywhere.
 */

const recoleccionDatosActiva = false;

function prepareAggregatedData(state) {
  if (!recoleccionDatosActiva) return null;

  // Only aggregated, anonymous data — no personal identifiers
  return {
    categories_used: state.transactions?.map(t => t.category).filter(Boolean),
    liev_index_range: state.lievIndex ? classifyRange(state.lievIndex) : null,
    active_modules: detectActiveModules(state),
    // No names, amounts, account numbers, or any personal data
  };
}

function classifyRange(score) {
  if (score >= 80) return 'high';
  if (score >= 50) return 'medium';
  return 'low';
}

function detectActiveModules(state) {
  const modules = [];
  if (state.debts?.length)        modules.push('debts');
  if (state.goals?.length)        modules.push('goals');
  if (state.loans?.length)        modules.push('loans');
  if (state.income_sources?.length) modules.push('income');
  return modules;
}

export { recoleccionDatosActiva, prepareAggregatedData };
