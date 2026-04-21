// pages/detail/detail.js
const db = wx.cloud.database();
const menuCollection = db.collection('menu');
const planCollection = db.collection('weekly_plans');
const app = getApp();

Page({
  data: {
    item: {},
    images: [],
    showDatePicker: false,
    weekDates: [],
    itemId: ''
  },

  onLoad(options) {
    const id = options.id;
    if (id) {
      this.setData({ itemId: id });
      if (options.meal) {
        try {
          const meal = JSON.parse(decodeURIComponent(options.meal));
          let images = meal.images || [];
          if (images.length === 0 && meal.menuImage) images = [meal.menuImage];
          this.setData({ item: meal, images });
        } catch (e) {}
      }
      this.loadItem(id);
    }
    this.initWeekDates();
  },

  onShow() {
    if (this.data.itemId) {
      this.loadItem(this.data.itemId);
    }
  },

  loadItem(id) {
    wx.showLoading({ title: '加载中' });
    menuCollection.doc(id).get().then(res => {
      wx.hideLoading();
      const item = res.data;
      let images = item.images || [];
      if (images.length === 0 && item.image) images = [item.image];
      this.setData({ item, images });
    }).catch(() => {
      wx.hideLoading();
      if (!this.data.item._id) {
        wx.showToast({ title: '菜品不存在', icon: 'none' });
        setTimeout(() => wx.navigateBack(), 1500);
      }
    });
  },

  // 从菜单移除（软删除）
  hideFromMenu() {
    if (!app.checkFamilyPermission()) return;
    wx.showModal({
      title: '从菜单移除',
      content: '移除后，菜单中将不再显示，但已加入计划的菜品仍可查看。',
      success: res => {
        if (res.confirm) {
          wx.showLoading({ title: '移除中' });
          menuCollection.doc(this.data.itemId).update({
            data: { visible: false }
          }).then(() => {
            wx.hideLoading();
            wx.showToast({ title: '已从菜单移除' });
            setTimeout(() => { wx.navigateBack(); }, 1500);
          }).catch(() => {
            wx.hideLoading();
            wx.showToast({ title: '操作失败', icon: 'none' });
          });
        }
      }
    });
  },

  addToCart() {
    if (!app.checkFamilyPermission()) return;
    const item = this.data.item;
    const cart = wx.getStorageSync('cart') || [];
    const price = item.price || 0;
    const existing = cart.find(i => i.id === item._id);
    if (existing) {
      existing.quantity++;
    } else {
      cart.push({ id: item._id, name: item.name, price: price, quantity: 1 });
    }
    wx.setStorageSync('cart', cart);
    wx.showToast({ title: '已加入点餐', icon: 'success' });
  },

  initWeekDates() {
    const today = new Date();
    const day = today.getDay();
    const diff = (day === 0 ? 6 : day - 1);
    const monday = new Date(today);
    monday.setDate(today.getDate() - diff);
    monday.setHours(0, 0, 0, 0);
    const weekDates = [];
    const dayNames = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];
    for (let i = 0; i < 14; i++) {
      const date = new Date(monday);
      date.setDate(monday.getDate() + i);
      const month = date.getMonth() + 1;
      const dayOfMonth = date.getDate();
      const dateStr = `${month}/${dayOfMonth}`;
      const dayIndex = i % 7;
      const weekLabel = i < 7 ? '本周' : '下周';
      const dayName = `${weekLabel}${dayNames[dayIndex]}`;
      weekDates.push({ date: date.toISOString(), dateStr, dayName });
    }
    this.setData({ weekDates });
  },

  planToWeekly() {
    if (!app.checkFamilyPermission()) return;
    this.setData({ showDatePicker: true });
  },

  closeDatePicker() {
    this.setData({ showDatePicker: false });
  },

  formatDateStr(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  },

  selectPlanDate(e) {
    if (!app.checkFamilyPermission()) return;
    const { date, datestr } = e.currentTarget.dataset;
    const item = this.data.item;
    const dateObj = new Date(date);
    const dateStr = this.formatDateStr(dateObj);
    const images = item.images || [];
    const firstImage = images.length > 0 ? images[0] : '';

    wx.showLoading({ title: '添加中' });
    planCollection.add({
      data: {
        menuId: item._id,
        menuName: item.name,
        menuImage: firstImage,
        images: images,
        date: dateObj,
        dateStr: dateStr,
        createTime: new Date(),
        uploaderOpenid: app.globalData.openid,
        uploaderName: (app.globalData.userInfo || {}).nickName || '家人',
        uploaderAvatar: (app.globalData.userInfo || {}).avatarUrl || ''
      }
    }).then(() => {
      wx.hideLoading();
      wx.showToast({ title: `已添加到${datestr}` });
      this.setData({ showDatePicker: false });
    }).catch(() => {
      wx.hideLoading();
      wx.showToast({ title: '添加失败', icon: 'none' });
    });
  },

  goToEdit() {
    if (!app.checkFamilyPermission()) return;
    wx.navigateTo({ url: `/pages/edit/edit?id=${this.data.itemId}` });
  }
});