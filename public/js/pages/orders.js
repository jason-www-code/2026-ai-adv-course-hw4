const { createApp, ref, onMounted } = Vue;

createApp({
  setup() {
    if (!Auth.requireAuth()) return {};

    const orders = ref([]);
    const loading = ref(true);

    const statusMap = {
      pending: { label: '待付款', cls: 'bg-apricot/20 text-apricot' },
      paid: { label: '已付款', cls: 'bg-sage/20 text-sage' },
      failed: { label: '付款失敗', cls: 'bg-red-100 text-red-600' },
    };

    // The API returns at most 50 orders per page; load every page so older orders stay visible
    async function fetchAllOrders() {
      const all = [];
      let page = 1;
      let totalPages = 1;
      do {
        const res = await apiFetch('/api/orders?limit=50&page=' + page);
        all.push(...res.data.orders);
        totalPages = res.data.pagination.totalPages;
        page += 1;
      } while (page <= totalPages);
      return all;
    }

    onMounted(async function () {
      try {
        orders.value = await fetchAllOrders();
      } catch (e) {
        orders.value = [];
      } finally {
        loading.value = false;
      }
    });

    return { orders, loading, statusMap, formatDate };
  }
}).mount('#app');
