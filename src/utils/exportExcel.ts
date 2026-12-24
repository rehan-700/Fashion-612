import * as XLSX from 'xlsx';
import { Order, OrderFinancial, Product, ProductCost, UserProfile } from '../types';
import { formatOrderDate } from '../services/store';

function todayStamp(): string {
  return new Date().toISOString().slice(0, 10);
}

function buildCustomerRows(users: UserProfile[]) {
  return users.map((u) => ({
    'Full Name': u.displayName || '',
    Email: u.email || '',
    'Mobile No.': u.phone || '',
    'Full Address': u.address || '',
    City: u.city || '',
    State: u.state || '',
    'PIN Code': u.pincode || '',
    'Terms Accepted': u.termsAccepted ? 'Yes' : 'No',
    'Terms Accepted Date': u.termsAcceptedAt ? formatOrderDate(u.termsAcceptedAt) : '',
    'Registered Date': formatOrderDate(u.createdAt),
    'User ID': u.userId,
  }));
}

function buildOrderRows(
  orders: Order[],
  financials: Record<string, OrderFinancial>,
  costs: Record<string, ProductCost>
) {
  return orders.map((o) => {
    const fin = financials[o.id];
    const estCost = o.items.reduce(
      (cs, item) => cs + (costs[item.productId]?.costPrice ?? 0) * item.quantity,
      0
    );
    const costTotal = fin?.costTotal ?? estCost;
    const netProfit = fin?.netProfit ?? o.total - o.shippingFee - costTotal;
    return {
      'Order ID': o.orderNumber,
      Date: formatOrderDate(o.createdAt),
      Status: o.status,
      'Customer Name': o.customerName,
      Email: o.customerEmail,
      'Mobile No.': o.phone,
      'Full Address': o.address,
      City: o.city,
      State: o.state,
      'PIN Code': o.pincode,
      Items: o.items
        .map((i) => `${i.name} (${i.size}) x${i.quantity}`)
        .join(' | '),
      'Payment Method': o.paymentMethod,
      'Payment Ref': o.paymentRef || '',
      Coupon: o.couponCode || '',
      'Subtotal (₹)': o.subtotal,
      'Discount (₹)': o.discount,
      'Shipping (₹)': o.shippingFee,
      'Total (₹)': o.total,
      'Private Cost (₹)': costTotal,
      'Net Profit (₹)': netProfit,
      Courier: o.courierName || '',
      'Tracking / AWB': o.trackingId || '',
      'Terms Accepted': o.termsAccepted ? 'Yes' : 'No',
      'Internal Note': fin?.internalNote || '',
    };
  });
}

function buildProductRows(products: Product[], costs: Record<string, ProductCost>) {
  return products.map((p) => {
    const cost = costs[p.id]?.costPrice ?? 0;
    return {
      SKU: p.sku,
      Name: p.name,
      Category: p.category,
      'Selling Price (₹)': p.price,
      'MRP (₹)': p.mrp,
      'Private Cost (₹)': cost,
      'Profit Per Unit (₹)': p.price - cost,
      Stock: p.stock,
      Sizes: p.sizes.join(', '),
      Fabric: p.fabric || '',
      Color: p.color || '',
      Status: p.active ? 'Live' : 'Hidden',
    };
  });
}

export function exportCustomersToExcel(users: UserProfile[]): void {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(buildCustomerRows(users));
  XLSX.utils.book_append_sheet(wb, ws, 'Customers');
  XLSX.writeFile(wb, `Fashion612-Customers-${todayStamp()}.xlsx`);
}

export function exportOrdersToExcel(
  orders: Order[],
  financials: Record<string, OrderFinancial>,
  costs: Record<string, ProductCost>
): void {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(buildOrderRows(orders, financials, costs));
  XLSX.utils.book_append_sheet(wb, ws, 'Orders');
  XLSX.writeFile(wb, `Fashion612-Orders-${todayStamp()}.xlsx`);
}

export function exportFullReportToExcel(
  users: UserProfile[],
  orders: Order[],
  products: Product[],
  financials: Record<string, OrderFinancial>,
  costs: Record<string, ProductCost>
): void {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(buildCustomerRows(users)), 'Customers');
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(buildOrderRows(orders, financials, costs)),
    'Orders'
  );
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(buildProductRows(products, costs)),
    'Products & Margins'
  );
  XLSX.writeFile(wb, `Fashion612-Full-Report-${todayStamp()}.xlsx`);
}
