const db = wx.cloud.database();
const orderCollection = db.collection('orders');
const app = getApp();

Page({
  data: {
    orders: [],
    filteredOrders: [],
    currentTab: 'all'
  },

  onShow() {
    this.loadOrders();
  },

  onPullDownRefresh() {
    this.loadOrders(true);
  },

  loadOrders(fromPullDown = false) {
    orderCollection.orderBy('createTime', 'desc').get().then(res => {
      const orders = res.data.map(order => ({
        ...order,
        createTime: this.formatTime(order.createTime)
      }));
      this.setData({ orders });
      this.filterOrders();
      if (fromPullDown) wx.stopPullDownRefresh();
    }).catch(() => {
      if (fromPullDown) wx.stopPullDownRefresh();
    });
  },

  formatTime(date) {
    const d = new Date(date);
    return `${d.getHours()}:${d.getMinutes().toString().padStart(2,'0')}`;
  },

  switchTab(e) {
    const tab = e.currentTarget.dataset.tab;
    this.setData({ currentTab: tab });
    this.filterOrders();
  },

  filterOrders() {
    const { orders, currentTab } = this.data;
    const openid = app.globalData.openid;
    let filtered = orders;
    if (currentTab === 'mine') {
      filtered = orders.filter(order => order.userId === openid);
    }
    this.setData({ filteredOrders: filtered });
  },

  finishOrder(e) {
    const id = e.currentTarget.dataset.id;
    orderCollection.doc(id).update({ data: { status: 'completed' } }).then(() => {
      wx.showToast({ title: '已完成' });
      this.loadOrders();
    });
  }
});