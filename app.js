// app.js
App({
  onLaunch() {
    wx.cloud.init({
      env: 'line-dog-menu-d3gmzmqtc9f23ce26', // 替换为你的环境ID
      traceUser: true
    });
    this.getOpenid();
  },

  getOpenid() {
    wx.cloud.callFunction({
      name: 'getOpenid',
      success: res => {
        const openid = res.result.openid;
        this.globalData.openid = openid;
        wx.setStorageSync('openid', openid);
        this.initUserRole(openid);       // 初始化用户角色
        this.loadUserInfoFromCloud();
      },
      fail: err => {
        console.error('获取openid失败，使用临时ID', err);
        let tempId = wx.getStorageSync('temp_openid');
        if (!tempId) {
          tempId = 'user_' + Date.now();
          wx.setStorageSync('temp_openid', tempId);
        }
        this.globalData.openid = tempId;
        this.globalData.userRole = 'guest'; // 临时角色为访客
        const localUser = wx.getStorageSync('userInfo');
        if (localUser) this.globalData.userInfo = localUser;
      }
    });
  },

  // 初始化用户角色：首次登录写入 guest，否则读取已有角色
  async initUserRole(openid) {
    const db = wx.cloud.database();
    try {
      const userRes = await db.collection('users').where({ _openid: openid }).get();
      if (userRes.data.length === 0) {
        // 首次登录，创建 guest 记录
        await db.collection('users').add({
          data: {
            _openid: openid,
            role: 'guest',
            createTime: new Date()
          }
        });
        this.globalData.userRole = 'guest';
      } else {
        this.globalData.userRole = userRes.data[0].role || 'guest';
      }
    } catch (e) {
      console.error('初始化用户角色失败', e);
      this.globalData.userRole = 'guest';
    }
  },

  // 刷新用户角色（用于认证后更新）
  async refreshUserRole() {
    const openid = this.globalData.openid;
    if (!openid) return;
    const db = wx.cloud.database();
    try {
      const userRes = await db.collection('users').where({ _openid: openid }).get();
      if (userRes.data.length > 0) {
        this.globalData.userRole = userRes.data[0].role || 'guest';
      }
    } catch (e) {
      console.error('刷新角色失败', e);
    }
  },

  loadUserInfoFromCloud() {
    const db = wx.cloud.database();
    const openid = this.globalData.openid;
    if (!openid) return;
    db.collection('users').where({ _openid: openid }).get().then(res => {
      if (res.data.length > 0) {
        const user = res.data[0];
        const userInfo = {
          nickName: user.nickName,
          avatarUrl: user.avatarUrl
        };
        this.globalData.userInfo = userInfo;
        wx.setStorageSync('userInfo', userInfo);
      } else {
        const localUser = wx.getStorageSync('userInfo');
        if (localUser) this.globalData.userInfo = localUser;
      }
    }).catch(err => console.error('加载云端用户信息失败', err));
  },

  saveUserInfoToCloud(userInfo) {
    const db = wx.cloud.database();
    const openid = this.globalData.openid;
    if (!openid) return;

    this.globalData.userInfo = userInfo;
    wx.setStorageSync('userInfo', userInfo);

    db.collection('users').where({ _openid: openid }).get().then(res => {
      if (res.data.length === 0) {
        db.collection('users').add({
          data: {
            nickName: userInfo.nickName,
            avatarUrl: userInfo.avatarUrl,
            role: this.globalData.userRole || 'guest',
            updateTime: new Date()
          }
        });
      } else {
        db.collection('users').doc(res.data[0]._id).update({
          data: {
            nickName: userInfo.nickName,
            avatarUrl: userInfo.avatarUrl,
            updateTime: new Date()
          }
        });
      }
    }).catch(err => console.error('保存用户信息失败', err));
  },

  // 权限检查方法：供页面调用
  checkFamilyPermission() {
    if (this.globalData.userRole === 'family') {
      return true;
    }
    wx.showModal({
      title: '需要家庭认证',
      content: '只有家庭成员才能使用此功能，是否去认证？',
      confirmText: '去认证',
      success(res) {
        if (res.confirm) {
          wx.navigateTo({ url: '/pages/profile/profile' });
        }
      }
    });
    return false;
  },

  globalData: {
    openid: null,
    userInfo: null,
    userRole: 'guest'   // 'guest' 或 'family'
  }
});