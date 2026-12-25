import * as XLSX from 'xlsx';
import { Order, OrderFinancial, PartnerSettings, Product, ProductCost, UserProfile } from '../types';
import { formatOrderDate } from '../services/store';
import { sanitizeSpreadsheetCell } from './commerce';

function todayStamp(): string {
  return new Date().toISOString().slice(0, 10);
}

function safe(v: string | undefined | null): string {
  return sanitizeSpreadsheetCell(v || '');
}

function adminLabel(
  id: string | undefined,
  partners?: Pick<PartnerSettings, 'partnerOneName' | 'partnerTwoName'>
): string {
  if (id === 'partner1') return partners?.partnerOneName || 'Partner 1';
  if (id === 'partner2') return partners?.partnerTwoName || 'Partner 2';
  return 'Unassigned';
}

function getCustomerAdminNames(
  userId: string,
  orders: Order[],
  partners?: Pick<PartnerSettings, 'partnerOneName' | 'partnerTwoName'>
): string {
  const adminIds = new Set<string>();
  for (const o of orders) {
    if (o.userId !== userId) continue;
    (o.assignedAdmins || []).forEach((id) => adminIds.add(id));
    (o.items || []).forEach((i) => {
      if (i.uploadedByAdminId) adminIds.add(i.uploadedByAdminId);
    });
  }
  if (adminIds.size === 0) return 'Unassigned';
  return Array.from(adminIds)
    .map((id) => adminLabel(id, partners))
    .join(', ');
}

function buildCustomerRows(
  users: UserProfile[],
  orders: Order[] = [],
  partners?: Pick<PartnerSettings, 'partnerOneName' | 'partnerTwoName'>
) {
  return users.map((u) => {
    const customerOrders = orders.filter((o) => o.userId === u.userId);
    return {
      'Full Name': safe(u.displayName),
      Email: safe(u.email),
      'Mobile No.': safe(u.phone),
      'Full Address': safe(u.address),
      City: safe(u.city),
      State: safe(u.state),
      'PIN Code': safe(u.pincode),
      'Admin Owner(s)': safe(getCustomerAdminNames(u.userId, orders, partners)),
      'Orders Placed': customerOrders.length,
      'Latest Tracking Code': safe(customerOrders[0]?.trackingId),
      'Terms Accepted': u.termsAccepted ? 'Yes' : 'No',
      'Terms Accepted Date': u.termsAcceptedAt ? formatOrderDate(u.termsAcceptedAt) : '',
      'Registered Date': formatOrderDate(u.createdAt),
      'User ID': safe(u.userId),
    };
  });
}

function buildOrderRows(
  orders: Order[],
  financials: Record<string, OrderFinancial>,
  costs: Record<string, ProductCost>,
  partners?: Pick<PartnerSettings, 'partnerOneName' | 'partnerTwoName'>
) {
  return orders.map((o) => {
    const fin = financials[o.id];
    const itemsList = Array.isArray(o.items) ? o.items : [];
    const estCost = itemsList.reduce(
      (cs, item) => cs + (costs[item.productId]?.costPrice ?? 0) * item.quantity,
      0
    );
    const costTotal = fin?.costTotal ?? estCost;
    const netProfit = fin?.netProfit ?? o.total - o.shippingFee - costTotal;
    const ownerIds = new Set<string>(o.assignedAdmins || []);
    const ownerPhones = new Set<string>();
    itemsList.forEach((it) => {
      if (it.uploadedByAdminId) ownerIds.add(it.uploadedByAdminId);
      if (it.uploadedByPhone) ownerPhones.add(it.uploadedByPhone);
    });

    return {
      'Order ID': safe(o.orderNumber),
      'Tracking Code': safe(o.trackingId),
      Courier: safe(o.courierName),
      Date: formatOrderDate(o.createdAt),
      Status: safe(o.status),
      'Assigned Admin(s)': safe(
        ownerIds.size > 0
          ? Array.from(ownerIds)
              .map((id) => adminLabel(id, partners))
              .join(', ')
          : 'Unassigned'
      ),
      'Admin Contact(s)': safe(Array.from(ownerPhones).join(', ')),
      'Customer Name': safe(o.customerName),
      Email: safe(o.customerEmail),
      'Mobile No.': safe(o.phone),
      'Full Address': safe(o.address),
      City: safe(o.city),
      State: safe(o.state),
      'PIN Code': safe(o.pincode),
      Items: safe(
        itemsList
          .map(
            (i) =>
              `${i.productCode ? `[${i.productCode}] ` : ''}${i.name} (${i.size}${i.color ? `, ${i.color}` : ''}) x${i.quantity}${
                i.uploadedByName ? ` [${i.uploadedByName}]` : ''
              }`
          )
          .join(' | ')
      ),
      'Payment Method': safe(o.paymentMethod),
      'Payment Status': safe(o.paymentStatus || (o.paymentMethod === 'COD' ? 'cod_pending' : 'pending')),
      'Payment Ref': safe(o.paymentRef),
      'Return Status': safe(o.returnStatus || 'none'),
      'Refund Status': safe(o.refundStatus || 'none'),
      Coupon: safe(o.couponCode),
      'Subtotal (₹)': o.subtotal,
      'Discount (₹)': o.discount,
      'Shipping (₹)': o.shippingFee,
      'Total (₹)': o.total,
      'Private Cost (₹)': costTotal,
      'Net Profit (₹)': netProfit,
      'Terms Accepted': o.termsAccepted ? 'Yes' : 'No',
      'Internal Note': safe(fin?.internalNote),
    };
  });
}

function buildTrackingRows(
  orders: Order[],
  partners?: Pick<PartnerSettings, 'partnerOneName' | 'partnerTwoName'>
) {
  return orders.map((o) => {
    const ownerIds = new Set<string>(o.assignedAdmins || []);
    (o.items || []).forEach((it) => {
      if (it.uploadedByAdminId) ownerIds.add(it.uploadedByAdminId);
    });
    return {
      'Tracking Code': safe(o.trackingId),
      'Order ID': safe(o.orderNumber),
      Status: safe(o.status),
      Courier: safe(o.courierName),
      'Customer Name': safe(o.customerName),
      'Mobile No.': safe(o.phone),
      'Delivery Address': safe(`${o.address}, ${o.city}, ${o.state} - ${o.pincode}`),
      'Assigned Admin(s)': safe(
        ownerIds.size > 0
          ? Array.from(ownerIds)
              .map((id) => adminLabel(id, partners))
              .join(', ')
          : 'Unassigned'
      ),
      'Total (₹)': o.total,
      Payment: safe(o.paymentMethod),
      'Order Date': formatOrderDate(o.createdAt),
    };
  });
}

function buildProductRows(
  products: Product[],
  costs: Record<string, ProductCost>,
  partners?: Pick<PartnerSettings, 'partnerOneName' | 'partnerTwoName'>
) {
  return products.map((p) => {
    const priv = costs[p.id];
    const cost = priv?.costPrice ?? 0;
    const sizesList = Array.isArray(p.sizes) ? p.sizes : [];
    const photoCount = Array.isArray(p.imageUrls) && p.imageUrls.length > 0 ? p.imageUrls.length : p.imageUrl ? 1 : 0;
    return {
      'F612 Product Code': safe(p.productCode || p.sku),
      SKU: safe(p.sku),
      'Meesho Code (Private Admin Only)': safe(priv?.meeshoProductCode || ''),
      'Sourcing Method': safe(priv?.sourcingMethod === 'meesho' ? 'Meesho-Sourced' : 'Own Inventory'),
      Name: safe(p.name),
      Category: safe(p.category),
      'Uploaded By Admin': safe(p.uploadedByName || adminLabel(p.uploadedByAdminId, partners)),
      'Admin Phone': safe(p.uploadedByPhone),
      'Photo Count': photoCount,
      'Selling Price (₹)': p.price,
      'MRP (₹)': p.mrp,
      'Private Cost (₹)': cost,
      'Profit Per Unit (₹)': p.price - cost,
      'Available Stock': p.stock,
      'Reserved Stock': p.reservedStockTotal ?? 0,
      'Manual OOS': p.manualOutOfStock ? 'Yes' : 'No',
      Sizes: safe(sizesList.join(', ')),
      Fabric: safe(p.fabric),
      Color: safe((p.colors && p.colors.length > 0 ? p.colors.join(', ') : p.color) || ''),
      Status: p.archived ? 'Archived' : p.active ? 'Live' : 'Hidden',
    };
  });
}

export function exportCustomersToExcel(
  users: UserProfile[],
  orders: Order[] = [],
  partners?: Pick<PartnerSettings, 'partnerOneName' | 'partnerTwoName'>,
  fileLabel = 'Customers'
): void {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(buildCustomerRows(users, orders, partners));
  XLSX.utils.book_append_sheet(wb, ws, 'Customers');
  XLSX.writeFile(wb, `Fashion612-${fileLabel}-${todayStamp()}.xlsx`);
}

export function exportOrdersToExcel(
  orders: Order[],
  financials: Record<string, OrderFinancial>,
  costs: Record<string, ProductCost>,
  partners?: Pick<PartnerSettings, 'partnerOneName' | 'partnerTwoName'>,
  fileLabel = 'Orders'
): void {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(buildOrderRows(orders, financials, costs, partners));
  XLSX.utils.book_append_sheet(wb, ws, 'Orders');
  XLSX.writeFile(wb, `Fashion612-${fileLabel}-${todayStamp()}.xlsx`);
}

export function exportTrackingAndOrdersToExcel(
  orders: Order[],
  financials: Record<string, OrderFinancial>,
  costs: Record<string, ProductCost>,
  partners?: Pick<PartnerSettings, 'partnerOneName' | 'partnerTwoName'>,
  fileLabel = 'Tracking-And-Orders'
): void {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(buildTrackingRows(orders, partners)),
    'Tracking Codes'
  );
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(buildOrderRows(orders, financials, costs, partners)),
    'Full Order Details'
  );
  XLSX.writeFile(wb, `Fashion612-${fileLabel}-${todayStamp()}.xlsx`);
}

export function exportProductsToExcel(
  products: Product[],
  costs: Record<string, ProductCost>,
  partners?: Pick<PartnerSettings, 'partnerOneName' | 'partnerTwoName'>,
  fileLabel = 'Products'
): void {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(buildProductRows(products, costs, partners)),
    'Products'
  );
  XLSX.writeFile(wb, `Fashion612-${fileLabel}-${todayStamp()}.xlsx`);
}

export function exportFullReportToExcel(
  users: UserProfile[],
  orders: Order[],
  products: Product[],
  financials: Record<string, OrderFinancial>,
  costs: Record<string, ProductCost>,
  partners?: Pick<PartnerSettings, 'partnerOneName' | 'partnerTwoName'>
): void {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(buildCustomerRows(users, orders, partners)),
    'Customers'
  );
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(buildOrderRows(orders, financials, costs, partners)),
    'Orders'
  );
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(buildTrackingRows(orders, partners)),
    'Tracking Codes'
  );
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(buildProductRows(products, costs, partners)),
    'Products & Margins'
  );
  XLSX.writeFile(wb, `Fashion612-Full-Report-${todayStamp()}.xlsx`);
}
