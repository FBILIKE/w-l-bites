const db = wx.cloud.database();
const menuCollection = db.collection('menu');
const orderCollection = db.collection('orders');
const app = getApp();

Page({
  data: {
    menuList: [],
    cartItems: [],
    cartTotal: 0,
    cartSum: 0,
    showCart: false,
    orderRemark: '',
    userInfo: {}
  },

  onLoad() {
    this.loadMenu();
    this.loadCartFromStorage();
    this.setData({ userInfo: app.globalData.userInfo || {} });
  },

  onShow() {
    this.loadMenu();
    this.loadCartFromStorage();
  },

  onPullDownRefresh() {
    this.loadMenu(true);
  },

  loadMenu(fromPullDown = false) {
    wx.showLoading({ title: '加载中' });
    menuCollection
      .orderBy('createTime', 'desc')
      .get()
      .then(res => {
        wx.hideLoading();
        // 过滤掉 visible === false 的菜品（软删除）
        const menuList = res.data.filter(item => item.visible !== false).map(item => {
          if (!item.images || item.images.length === 0) {
            if (item.image) {
              item.images = [item.image];
            } else {
              item.images = [];
            }
          }
          return item;
        });
        this.setData({ menuList });
        if (fromPullDown) wx.stopPullDownRefresh();
      })
      .catch(() => {
        wx.hideLoading();
        wx.showToast({ title: '加载失败', icon: 'none' });
        if (fromPullDown) wx.stopPullDownRefresh();
      });
  },

  goToDetail(e) {
    const id = e.currentTarget.dataset.id;
    wx.navigateTo({ url: `/pages/detail/detail?id=${id}` });
  },

  loadCartFromStorage() {
    const cart = wx.getStorageSync('cart') || [];
    this.setData({ cartItems: cart });
    this.calcCartTotal();
  },

  saveCartToStorage() {
    wx.setStorageSync('cart', this.data.cartItems);
    this.calcCartTotal();
  },

  calcCartTotal() {
    let total = 0, sum = 0;
    this.data.cartItems.forEach(item => {
      total += item.quantity;
      sum += (item.price || 0) * item.quantity;
    });
    this.setData({ cartTotal: total, cartSum: sum.toFixed(2) });
  },

  addToCart(e) {
    if (!app.checkFamilyPermission()) return;

    const item = e.currentTarget.dataset.item;
    const cart = this.data.cartItems;
    const price = item.price || 0;
    const existing = cart.find(i => i.id === item._id);
    if (existing) {
      existing.quantity++;
    } else {
      cart.push({ id: item._id, name: item.name, price: price, quantity: 1 });
    }
    this.setData({ cartItems: cart });
    this.saveCartToStorage();
    wx.showToast({ title: '已加入', icon: 'success' });
  },

  decreaseQty(e) {
    const id = e.currentTarget.dataset.id;
    const cart = this.data.cartItems;
    const item = cart.find(i => i.id === id);
    if (item.quantity > 1) {
      item.quantity--;
    } else {
      const index = cart.findIndex(i => i.id === id);
      cart.splice(index, 1);
    }
    this.setData({ cartItems: cart });
    this.saveCartToStorage();
  },

  increaseQty(e) {
    const id = e.currentTarget.dataset.id;
    const cart = this.data.cartItems;
    const item = cart.find(i => i.id === id);
    item.quantity++;
    this.setData({ cartItems: cart });
    this.saveCartToStorage();
  },

  clearCart() {
    this.setData({ cartItems: [], orderRemark: '' });
    this.saveCartToStorage();
  },

  toggleCart() {
    if (!this.data.showCart) this.loadCartFromStorage();
    this.setData({ showCart: !this.data.showCart });
  },

  onRemarkInput(e) {
    this.setData({ orderRemark: e.detail.value });
  },

  deleteMenuItem(e) {
    if (!app.checkFamilyPermission()) return;

    const id = e.currentTarget.dataset.id;
    wx.showModal({
      title: '确认删除',
      success: res => {
        if (res.confirm) {
          menuCollection.doc(id).update({ data: { visible: false } }).then(() => {
            wx.showToast({ title: '已从菜单移除' });
            this.loadMenu();
          }).catch(() => {
            wx.showToast({ title: '操作失败', icon: 'none' });
          });
        }
      }
    });
  },

  submitOrder() {
    if (!app.checkFamilyPermission()) return;

    if (this.data.cartItems.length === 0) {
      wx.showToast({ title: '购物车空空', icon: 'none' });
      return;
    }
    const userId = app.globalData.openid;
    let userInfo = app.globalData.userInfo || wx.getStorageSync('userInfo') || {};

    const doSubmit = (finalUserInfo) => {
      wx.showModal({
        title: '确认下单',
        content: `共${this.data.cartTotal}件，合计¥${this.data.cartSum}`,
        success: res => {
          if (res.confirm) {
            wx.showLoading({ title: '下单中' });
            orderCollection.add({
              data: {
                items: this.data.cartItems,
                total: parseFloat(this.data.cartSum),
                userId,
                userName: finalUserInfo.nickName || '家人',
                userAvatar: finalUserInfo.avatarUrl || '',
                remark: this.data.orderRemark,
                createTime: new Date(),
                status: 'pending'
              }
            }).then(() => {
              wx.hideLoading();
              wx.showToast({ title: '下单成功！' });
              wx.vibrateShort({ type: 'light' });
              this.clearCart();
              this.setData({ showCart: false });
            }).catch(() => {
              wx.hideLoading();
              wx.showToast({ title: '下单失败', icon: 'none' });
            });
          }
        }
      });
    };

    if (userInfo.nickName && userInfo.avatarUrl) {
      doSubmit(userInfo);
    } else {
      wx.getUserProfile({
        desc: '用于在订单中显示您的身份',
        success: (res) => {
          userInfo = res.userInfo;
          app.globalData.userInfo = userInfo;
          wx.setStorageSync('userInfo', userInfo);
          app.saveUserInfoToCloud(userInfo);
          doSubmit(userInfo);
        },
        fail: () => {
          wx.showToast({ title: '将使用默认身份下单', icon: 'none' });
          doSubmit({ nickName: '家人', avatarUrl: '' });
        }
      });
    }
  }
});