const db = wx.cloud.database();
const menuCollection = db.collection('menu');
const planCollection = db.collection('weekly_plans');
const app = getApp();

Page({
  data: {
    images: [],
    uploading: false,
    uploadingMenu: false,
    targetDate: '',
    targetDateStr: '',
    name: '',
    price: '',
    description: ''
  },

  onLoad(options) {
    if (options.date) {
      this.setData({
        targetDate: options.date,
        targetDateStr: options.dateStr || ''
      });
    }
  },

  onNameInput(e) { this.setData({ name: e.detail.value }); },
  onPriceInput(e) { this.setData({ price: e.detail.value }); },
  onDescInput(e) { this.setData({ description: e.detail.value }); },

  chooseImage() {
    const remain = 5 - this.data.images.length;
    if (remain <= 0) return wx.showToast({ title: '最多上传5张', icon: 'none' });
    wx.chooseMedia({
      count: remain,
      mediaType: ['image'],
      sizeType: ['compressed'],
      sourceType: ['album', 'camera'],
      success: res => {
        const newPaths = res.tempFiles.map(f => f.tempFilePath);
        this.setData({ images: this.data.images.concat(newPaths) });
      }
    });
  },

  removeImage(e) {
    const index = e.currentTarget.dataset.index;
    const images = this.data.images;
    images.splice(index, 1);
    this.setData({ images });
  },

  async uploadImages(paths) {
    const promises = paths.map(path => {
      const cloudPath = `menu/${Date.now()}-${Math.random().toString(36).substr(2,6)}.jpg`;
      return wx.cloud.uploadFile({ cloudPath, filePath: path }).then(res => res.fileID);
    });
    return Promise.all(promises);
  },

  formatDateStr(date) {
    const d = new Date(date);
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  },

  // 粘贴并智能识别
  async pasteAndRecognize() {
    try {
      const res = await wx.getClipboardData();
      const text = res.data;
      if (!text) {
        wx.showToast({ title: '剪贴板为空', icon: 'none' });
        return;
      }

      wx.showLoading({ title: 'AI识别中...' });
      
      const result = await wx.cloud.callFunction({
        name: 'parseRecipe',
        data: { text }
      });
      
      wx.hideLoading();
      
      const { name, price, description } = result.result;
      this.setData({ name, price, description });
      
      if (name) {
        wx.showToast({ title: '识别成功，请核对', icon: 'success' });
      } else {
        wx.showToast({ title: '未识别到有效信息', icon: 'none' });
      }
    } catch (err) {
      wx.hideLoading();
      console.error('识别失败', err);
      this.fallbackParse();
    }
  },

  // 降级方案：本地正则解析
  fallbackParse() {
    wx.getClipboardData({
      success: res => {
        const text = res.data;
        if (!text) return;
        
        const lines = text.split('\n').filter(l => l.trim());
        let name = lines[0]?.trim() || '';
        let price = '';
        let description = lines.slice(1).join('\n').trim();
        
        const priceMatch = text.match(/[¥￥]\s*(\d+\.?\d*)|(\d+\.?\d*)\s*元|价格[：:]\s*(\d+\.?\d*)/);
        if (priceMatch) {
          price = priceMatch[1] || priceMatch[2] || priceMatch[3] || '';
        }
        
        this.setData({ name, price, description });
        wx.showToast({ title: '已本地识别，请核对', icon: 'none' });
      }
    });
  },

  async submitAddWithPlan() {
    if (!app.checkFamilyPermission()) return;

    const name = this.data.name.trim();
    if (!name) return wx.showToast({ title: '请填写菜品名称', icon: 'none' });
    if (this.data.images.length === 0) return wx.showToast({ title: '请至少上传一张图片', icon: 'none' });

    this.setData({ uploading: true });
    wx.showLoading({ title: '保存中' });

    try {
      const fileIDs = await this.uploadImages(this.data.images);
      
      const menuRes = await menuCollection.add({
        data: {
          name: name,
          images: fileIDs,
          price: this.data.price ? Number(this.data.price) : null,
          description: this.data.description.trim() || '',
          createTime: new Date(),
          updateTime: new Date(),
          uploader: app.globalData.openid,
          visible: true
        }
      });
      const newMenuId = menuRes._id;

      if (this.data.targetDate) {
        const userInfo = app.globalData.userInfo || wx.getStorageSync('userInfo') || {};
        const openid = app.globalData.openid;
        const date = new Date(this.data.targetDate);
        const dateStr = this.formatDateStr(date);
        const firstImage = fileIDs.length > 0 ? fileIDs[0] : '';

        await planCollection.add({
          data: {
            menuId: newMenuId,
            menuName: name,
            menuImage: firstImage,
            images: fileIDs,
            date: date,
            dateStr: dateStr,
            createTime: new Date(),
            uploaderOpenid: openid,
            uploaderName: userInfo.nickName || '家人',
            uploaderAvatar: userInfo.avatarUrl || ''
          }
        });
      }

      wx.hideLoading();
      wx.showToast({ title: '添加成功' });
      setTimeout(() => { wx.navigateBack(); }, 1500);
    } catch (err) {
      wx.hideLoading();
      console.error('添加失败', err);
      wx.showToast({ title: '添加失败', icon: 'none' });
    } finally {
      this.setData({ uploading: false });
    }
  },

  async submitAddToMenuOnly() {
    if (!app.checkFamilyPermission()) return;

    const name = this.data.name.trim();
    if (!name) return wx.showToast({ title: '请填写菜品名称', icon: 'none' });
    if (this.data.images.length === 0) return wx.showToast({ title: '请至少上传一张图片', icon: 'none' });

    this.setData({ uploadingMenu: true });
    wx.showLoading({ title: '保存中' });

    try {
      const fileIDs = await this.uploadImages(this.data.images);
      await menuCollection.add({
        data: {
          name: name,
          images: fileIDs,
          price: this.data.price ? Number(this.data.price) : null,
          description: this.data.description.trim() || '',
          createTime: new Date(),
          updateTime: new Date(),
          uploader: app.globalData.openid,
          visible: true
        }
      });

      wx.hideLoading();
      wx.showToast({ title: '已添加至菜单' });
      setTimeout(() => { wx.navigateBack(); }, 1500);
    } catch (err) {
      wx.hideLoading();
      console.error('添加失败', err);
      wx.showToast({ title: '添加失败', icon: 'none' });
    } finally {
      this.setData({ uploadingMenu: false });
    }
  },

  cancel() {
    wx.navigateBack();
  }
});