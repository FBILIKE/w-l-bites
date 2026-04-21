const db = wx.cloud.database();
const menuCollection = db.collection('menu');
const app = getApp();

Page({
  data: {
    item: {},
    images: [],
    originalImages: [],
    uploading: false,
    itemId: ''
  },

  onLoad(options) {
    const id = options.id;
    if (id) {
      this.setData({ itemId: id });
      this.loadItem(id);
    }
  },

  loadItem(id) {
    wx.showLoading({ title: '加载中' });
    menuCollection.doc(id).get().then(res => {
      wx.hideLoading();
      const item = res.data;
      let images = item.images || [];
      if (images.length === 0 && item.image) images = [item.image];
      this.setData({
        item,
        images: images.slice(),
        originalImages: images.slice()
      });
    }).catch(() => {
      wx.hideLoading();
      wx.showToast({ title: '加载失败', icon: 'none' });
    });
  },

  chooseImage() {
    const remain = 5 - this.data.images.length;
    if (remain <= 0) return wx.showToast({ title: '最多5张', icon: 'none' });
    wx.chooseMedia({
      count: remain,
      mediaType: ['image'],
      sizeType: ['compressed'],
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

  isCloudFileID(path) {
    return path && path.startsWith('cloud://');
  },

  async uploadNewImages() {
    const newPaths = this.data.images.filter(p => !this.isCloudFileID(p));
    const promises = newPaths.map(path => {
      const cloudPath = `menu/${Date.now()}-${Math.random().toString(36).substr(2,6)}.jpg`;
      return wx.cloud.uploadFile({ cloudPath, filePath: path }).then(res => res.fileID);
    });
    const newFileIDs = await Promise.all(promises);
    const oldCloudImages = this.data.images.filter(p => this.isCloudFileID(p));
    return oldCloudImages.concat(newFileIDs);
  },

  async submitEdit(e) {
    if (!app.checkFamilyPermission()) return;

    const { name, price, description } = e.detail.value;
    if (!name.trim()) return wx.showToast({ title: '菜名不能为空', icon: 'none' });
    if (this.data.images.length === 0) return wx.showToast({ title: '至少保留一张图片', icon: 'none' });

    this.setData({ uploading: true });
    wx.showLoading({ title: '保存中' });

    try {
      const finalImages = await this.uploadNewImages();
      await menuCollection.doc(this.data.itemId).update({
        data: {
          name: name.trim(),
          images: finalImages,
          price: price ? Number(price) : null,
          description: description.trim() || '',
          updateTime: new Date()
        }
      });
      wx.hideLoading();
      wx.showToast({ title: '修改成功' });
      setTimeout(() => { wx.navigateBack(); }, 1500);
    } catch (err) {
      wx.hideLoading();
      console.error('保存失败', err);
      wx.showToast({ title: '保存失败', icon: 'none' });
    } finally {
      this.setData({ uploading: false });
    }
  },

  cancel() {
    wx.navigateBack();
  }
});