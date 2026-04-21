const app = getApp();
const db = wx.cloud.database();

Page({
  data: {
    userInfo: {},
    userRole: 'guest',
    showNicknameSheet: false,
    showNicknameModal: false,
    tempNickname: '',
    password: ''
  },

  onShow() {
    this.setData({ 
      userInfo: app.globalData.userInfo || {},
      userRole: app.globalData.userRole || 'guest'
    });
  },

  onChooseAvatar(e) {
    const { avatarUrl } = e.detail;
    if (!avatarUrl) return;

    wx.showLoading({ title: '更新中...' });
    const cloudPath = `avatars/${app.globalData.openid}_${Date.now()}.png`;
    wx.cloud.uploadFile({
      cloudPath,
      filePath: avatarUrl,
      success: res => {
        const userInfo = { ...this.data.userInfo, avatarUrl: res.fileID };
        this.setData({ userInfo });
        app.saveUserInfoToCloud(userInfo);
        wx.hideLoading();
        wx.showToast({ title: '头像已更新', icon: 'success' });
      },
      fail: err => {
        wx.hideLoading();
        console.error('上传头像失败', err);
        wx.showToast({ title: '更新失败', icon: 'none' });
      }
    });
  },

  showNicknameSheet() {
    this.setData({ showNicknameSheet: true });
  },

  hideNicknameSheet() {
    this.setData({ showNicknameSheet: false });
  },

  useWechatNickname() {
    this.setData({ showNicknameSheet: false, showNicknameModal: true, tempNickname: this.data.userInfo.nickName || '' });
  },

  hideNicknameModal() {
    this.setData({ showNicknameModal: false });
  },

  stopPropagation() {},

  onNicknameInput(e) {
    this.setData({ tempNickname: e.detail.value });
  },

  confirmNickname() {
    const nickName = this.data.tempNickname.trim();
    if (!nickName) {
      wx.showToast({ title: '昵称不能为空', icon: 'none' });
      return;
    }
    if (nickName === this.data.userInfo.nickName) {
      this.setData({ showNicknameModal: false });
      return;
    }

    const userInfo = { ...this.data.userInfo, nickName };
    this.setData({ userInfo, showNicknameModal: false });
    app.saveUserInfoToCloud(userInfo);
    wx.showToast({ title: '昵称已更新', icon: 'success' });
  },

  onPasswordInput(e) {
    this.setData({ password: e.detail.value });
  },

  // 提交家庭认证
  async submitFamilyAuth() {
    const password = this.data.password.trim();
    if (!password || password.length !== 6) {
      wx.showToast({ title: '请输入6位家庭口令', icon: 'none' });
      return;
    }

    wx.showLoading({ title: '验证中...' });
    const db = wx.cloud.database();
    const _ = db.command;

    try {
      const familyRes = await db.collection('family').where({
        password: _.eq(password)
      }).get();

      if (familyRes.data.length > 0) {
        // 口令正确，升级用户角色
        await db.collection('users').where({ _openid: app.globalData.openid }).update({
          data: { role: 'family' }
        });
        app.globalData.userRole = 'family';
        this.setData({ userRole: 'family', password: '' });
        wx.hideLoading();
        wx.showToast({ title: '认证成功！', icon: 'success' });
      } else {
        wx.hideLoading();
        wx.showToast({ title: '口令错误', icon: 'error' });
      }
    } catch (e) {
      wx.hideLoading();
      console.error('认证失败', e);
      wx.showToast({ title: '认证失败，请重试', icon: 'none' });
    }
  },

  goToUpload() {
    if (!app.checkFamilyPermission()) return;
    wx.navigateTo({ url: '/pages/upload/upload' });
  },

  goToOrders() {
    wx.switchTab({ url: '/pages/orders/orders' });
  },

  clearCache() {
    wx.showModal({
      title: '清理缓存',
      content: '将清除本地购物车数据',
      success: res => {
        if (res.confirm) {
          wx.clearStorageSync();
          wx.showToast({ title: '已清理' });
        }
      }
    });
  },

  about() {
    wx.showModal({
      title: 'W&L Bites',
      content: '专属于W&L的家庭厨房，一起点菜，一起做饭。\n版本：2.0.0',
      showCancel: false
    });
  }
});