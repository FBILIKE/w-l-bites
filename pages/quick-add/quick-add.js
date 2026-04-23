const db = wx.cloud.database();
const menuCollection = db.collection('menu');
const planCollection = db.collection('weekly_plans');
const app = getApp();
const config = require('../../config.js');  // 引入配置文件

// ========== 百度OCR配置（请替换为你的API Key和Secret Key） ==========
const BAIDU_OCR_API_KEY = config.BAIDU_OCR_API_KEY;
const BAIDU_OCR_SECRET_KEY = config.BAIDU_OCR_SECRET_KEY;
let baiduAccessToken = null;
let tokenExpireTime = 0;

async function getBaiduAccessToken() {
  if (baiduAccessToken && Date.now() < tokenExpireTime) {
    return baiduAccessToken;
  }
  return new Promise((resolve, reject) => {
    wx.request({
      url: 'https://aip.baidubce.com/oauth/2.0/token',
      method: 'POST',
      data: {
        grant_type: 'client_credentials',
        client_id: BAIDU_OCR_API_KEY,
        client_secret: BAIDU_OCR_SECRET_KEY
      },
      header: { 'Content-Type': 'application/x-www-form-urlencoded' },
      success: res => {
        if (res.data.access_token) {
          baiduAccessToken = res.data.access_token;
          tokenExpireTime = Date.now() + (res.data.expires_in - 60) * 1000;
          resolve(baiduAccessToken);
        } else {
          reject(res.data);
        }
      },
      fail: reject
    });
  });
}

async function imageToBase64(imagePath) {
  return new Promise((resolve, reject) => {
    wx.getImageInfo({
      src: imagePath,
      success: (imgInfo) => {
        const maxWidth = 1024;
        if (imgInfo.width > maxWidth) {
          wx.compressImage({
            src: imagePath,
            quality: 80,
            compressedWidth: maxWidth,
            success: (compressRes) => {
              const fs = wx.getFileSystemManager();
              const base64 = fs.readFileSync(compressRes.tempFilePath, 'base64');
              resolve(base64);
            },
            fail: () => {
              const fs = wx.getFileSystemManager();
              resolve(fs.readFileSync(imagePath, 'base64'));
            }
          });
        } else {
          const fs = wx.getFileSystemManager();
          resolve(fs.readFileSync(imagePath, 'base64'));
        }
      },
      fail: reject
    });
  });
}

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
        const wasEmpty = this.data.images.length === 0;
        const allImages = this.data.images.concat(newPaths);
        this.setData({ images: allImages });
        console.log('已选择图片，总数:', allImages.length);

        if (wasEmpty && !this.data.name.trim()) {
          this.autoRecognizeImage(allImages[0]);
        }
      },
      fail: err => {
        console.error('选择图片失败', err);
        wx.showToast({ title: '选择图片失败', icon: 'none' });
      }
    });
  },

  async autoRecognizeImage(imagePath) {
    if (this.data.name.trim()) return;
    
    wx.showLoading({ title: '提取图片文字...' });
    
    try {
      const base64 = await imageToBase64(imagePath);
      const accessToken = await getBaiduAccessToken();
      
      const ocrRes = await new Promise((resolve, reject) => {
        wx.request({
          url: `https://aip.baidubce.com/rest/2.0/ocr/v1/general_basic?access_token=${accessToken}`,
          method: 'POST',
          data: { image: base64 },
          header: { 'Content-Type': 'application/x-www-form-urlencoded' },
          success: resolve,
          fail: reject
        });
      });
      
      wx.hideLoading();
      
      if (ocrRes.data.error_code) {
        console.error('百度OCR错误:', ocrRes.data);
        wx.showToast({ title: '文字提取失败', icon: 'none' });
        return;
      }
      
      const words = ocrRes.data.words_result.map(item => item.words);
      const text = words.join('\n');
      console.log('百度OCR提取文字:', text);
      
      if (!text) {
        wx.showToast({ title: '图片中未检测到文字', icon: 'none' });
        return;
      }
      
      this.parseTextWithDeepSeek(text);
    } catch (err) {
      wx.hideLoading();
      console.error('OCR调用失败:', err);
      wx.showToast({ title: '识别服务异常', icon: 'none' });
    }
  },

  async parseTextWithDeepSeek(text) {
    try {
      wx.showLoading({ title: 'AI解析中...' });
      const res = await wx.cloud.callFunction({
        name: 'parseRecipe',
        data: { text }
      });
      wx.hideLoading();
      
      const result = res.result || res;
      const name = result.name || '';
      const price = result.price || '';
      const description = result.description || '';
      
      if (name) {
        this.setData({ name, price, description });
        wx.showToast({ title: '识别成功', icon: 'success' });
      } else {
        this.setData({ description: text });
        wx.showToast({ title: '文字已填入描述', icon: 'success' });
      }
    } catch (err) {
      wx.hideLoading();
      this.setData({ description: text });
      wx.showToast({ title: '文字已填入描述', icon: 'success' });
    }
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

  async pasteAndRecognize() {
    try {
      const clipboardRes = await wx.getClipboardData();
      const text = clipboardRes.data;
      if (!text) {
        wx.showToast({ title: '剪贴板为空', icon: 'none' });
        return;
      }

      wx.showLoading({ title: 'AI识别中...' });
      
      const res = await wx.cloud.callFunction({
        name: 'parseRecipe',
        data: { text }
      });
      
      wx.hideLoading();
      
      const result = res.result || res;
      const name = result.name || '';
      const price = result.price || '';
      const description = result.description || '';

      if (name) {
        this.setData({ name, price, description });
        wx.showToast({ title: '识别成功', icon: 'success' });
      } else {
        this.fallbackParseText(text);
      }
    } catch (err) {
      wx.hideLoading();
      console.error('识别失败', err);
      const text = (await wx.getClipboardData()).data;
      if (text) this.fallbackParseText(text);
    }
  },

  fallbackParseText(text) {
    const lines = text.split('\n').filter(l => l.trim());
    let name = lines[0]?.trim() || '';
    let price = '';
    let description = lines.slice(1).join('\n').trim();
    
    const priceMatch = text.match(/[¥￥]\s*(\d+\.?\d*)|(\d+\.?\d*)\s*元|价格[：:]\s*(\d+\.?\d*)/);
    if (priceMatch) {
      price = priceMatch[1] || priceMatch[2] || priceMatch[3] || '';
    }
    
    this.setData({ name, price, description });
    if (name) {
      wx.showToast({ title: '已本地识别', icon: 'success' });
    } else {
      wx.showToast({ title: '未识别到有效信息', icon: 'none' });
    }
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