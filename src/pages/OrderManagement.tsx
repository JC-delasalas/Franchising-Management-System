import OrdersList from './OrdersList';

/**
 * Legacy route (/order-management). It duplicated the orders list with its own
 * metrics and a multi-level approval flow that no longer matches the data model.
 * The single source of truth is now the shared, role-aware orders list (/orders);
 * approvals happen only in /order-approvals.
 */
const OrderManagement = OrdersList;

export default OrderManagement;
