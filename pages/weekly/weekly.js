// pages/weekly/weekly.js
const db = wx.cloud.database();
const planCollection = db.collection('weekly_plans');
const menuCollection = db.collection('menu');
const app = getApp();

Page({
  data: {
    currentWeekStart: null,
    weekRange: '',
    weekDays: [],
    filteredWeekDays: [],
    menuList: [],           // 原始所有可见菜品
    filteredMenuList: [],   // 搜索过滤后的菜品
    showAddModal: false,
    selectedDate: '',
    selectedDateStr: '',
    currentTab: 'all',
    pendingDate: '',
    pendingDateStr: '',
    searchKeyword: ''       // 搜索关键词
  },

  onLoad() {
    const today = new Date();
    this.setWeekStart(today);
    this.loadMenu();
  },

  onShow() {
    this.loadWeekPlans();
    this.loadMenu();
  },

  onPullDownRefresh() {
    this.loadWeekPlans(true);
  },

  formatDateStr(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  },

  setWeekStart(date) {
    const day = date.getDay();
    const diff = (day === 0 ? 6 : day - 1);
    const monday = new Date(date);
    monday.setDate(date.getDate() - diff);
    monday.setHours(0, 0, 0, 0);
    this.setData({ currentWeekStart: monday });
    this.loadWeekPlans();
  },

  loadWeekPlans(fromPullDown = false) {
    const start = new Date(this.data.currentWeekStart);
    const end = new Date(start);
    end.setDate(start.getDate() + 6);
    const startStr = this.formatDateStr(start);
    const endStr = this.formatDateStr(end);

    return planCollection.where({
      dateStr: db.command.gte(startStr).and(db.command.lte(endStr))
    }).get().then(res => {
      const days = [];
      for (let i = 0; i < 7; i++) {
        const date = new Date(start);
        date.setDate(start.getDate() + i);
        const dayNames = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];
        const dateStr = `${date.getMonth() + 1}/${date.getDate()}`;
        let meals = res.data.filter(item => item.dateStr === this.formatDateStr(date));
        meals = meals.map(meal => {
          if (!meal.images || meal.images.length === 0) {
            if (meal.menuImage) {
              meal.images = [meal.menuImage];
            } else {
              meal.images = [];
            }
          }
          return meal;
        });
        days.push({ date: date.toISOString(), dayName: dayNames[i], dateStr, meals });
      }
      const weekRange = `${start.getMonth() + 1}/${start.getDate()} - ${end.getMonth() + 1}/${end.getDate()}`;
      this.setData({ weekDays: days, weekRange });
      this.filterDays();
      if (fromPullDown) wx.stopPullDownRefresh();
    }).catch(err => {
      console.error('加载计划失败', err);
      wx.showToast({ title: '加载失败', icon: 'none' });
      if (fromPullDown) wx.stopPullDownRefresh();
    });
  },

  filterDays() {
    const { weekDays, currentTab } = this.data;
    const openid = app.globalData.openid;

    const filtered = weekDays.map(day => {
      let meals = day.meals;
      if (currentTab === 'mine') {
        meals = meals.filter(meal => meal.uploaderOpenid === openid);
      }
      return { ...day, meals };
    }).filter(day => day.meals.length > 0 || currentTab === 'all');

    this.setData({ filteredWeekDays: filtered });
  },

  switchTab(e) {
    const tab = e.currentTarget.dataset.tab;
    this.setData({ currentTab: tab });
    this.filterDays();
  },

  // 加载菜单
  loadMenu() {
    menuCollection
      .orderBy('createTime', 'desc')
      .get()
      .then(res => {
        const menuList = res.data.filter(item => {
          // 过滤掉明确标记为不可见的菜品
          if (item.visible === false) return false;
          return true;
        }).map(item => {
          if (!item.images || item.images.length === 0) {
            if (item.image) {
              item.images = [item.image];
            } else {
              item.images = [];
            }
          }
          return item;
        });
        this.setData({ 
          menuList,
          filteredMenuList: menuList   // 初始全部显示
        });
      })
      .catch(err => {
        console.error('加载菜单失败', err);
      });
  },

  // 🔥 搜索输入
  onSearchInput(e) {
    const keyword = e.detail.value.trim().toLowerCase();
    this.setData({ searchKeyword: keyword });
    this.filterMenuByKeyword(keyword);
  },

  // 清除搜索
  clearSearch() {
    this.setData({ searchKeyword: '' });
    this.filterMenuByKeyword('');
  },

  // 根据关键词过滤菜单
  filterMenuByKeyword(keyword) {
    const { menuList } = this.data;
    if (!keyword) {
      this.setData({ filteredMenuList: menuList });
      return;
    }
    const filtered = menuList.filter(item => 
      item.name.toLowerCase().includes(keyword)
    );
    this.setData({ filteredMenuList: filtered });
  },

  prevWeek() {
    const newStart = new Date(this.data.currentWeekStart);
    newStart.setDate(newStart.getDate() - 7);
    this.setData({ currentWeekStart: newStart });
    this.loadWeekPlans();
  },

  nextWeek() {
    const newStart = new Date(this.data.currentWeekStart);
    newStart.setDate(newStart.getDate() + 7);
    this.setData({ currentWeekStart: newStart });
    this.loadWeekPlans();
  },

  addPlan(e) {
    if (!app.checkFamilyPermission()) return;
    const dateIso = e.currentTarget.dataset.date;
    const dateObj = new Date(dateIso);
    const str = `${dateObj.getMonth() + 1}/${dateObj.getDate()}`;
    // 打开弹窗时重置搜索状态
    this.setData({
      showAddModal: true,
      selectedDate: dateIso,
      selectedDateStr: str,
      pendingDate: dateIso,
      pendingDateStr: str,
      searchKeyword: '',
      filteredMenuList: this.data.menuList   // 重置为全部
    });
  },

  closeModal() {
    this.setData({ showAddModal: false });
  },

  selectMenuItem(e) {
    if (!app.checkFamilyPermission()) return;
    const item = e.currentTarget.dataset.item;
    const date = new Date(this.data.selectedDate);
    const dateStr = this.formatDateStr(date);
    const images = item.images || (item.image ? [item.image] : []);
    const firstImage = images.length > 0 ? images[0] : '';

    const userInfo = app.globalData.userInfo || wx.getStorageSync('userInfo') || {};
    const openid = app.globalData.openid;

    planCollection.add({
      data: {
        menuId: item._id,
        menuName: item.name,
        menuImage: firstImage,
        images: images,
        date: date,
        dateStr: dateStr,
        createTime: new Date(),
        uploaderOpenid: openid,
        uploaderName: userInfo.nickName || '家人',
        uploaderAvatar: userInfo.avatarUrl || ''
      }
    }).then(() => {
      wx.showToast({ title: '添加成功' });
      this.closeModal();
      this.loadWeekPlans();
    }).catch(() => {
      wx.showToast({ title: '添加失败', icon: 'none' });
    });
  },

  goToQuickAdd() {
    if (!app.checkFamilyPermission()) return;
    this.setData({ showAddModal: false });
    wx.navigateTo({
      url: `/pages/quick-add/quick-add?date=${this.data.pendingDate}&dateStr=${this.data.pendingDateStr}`
    });
  },

  deletePlan(e) {
    if (!app.checkFamilyPermission()) return;
    const id = e.currentTarget.dataset.id;
    planCollection.doc(id).remove().then(() => {
      wx.showToast({ title: '已移除' });
      this.loadWeekPlans();
    }).catch(err => {
      console.error('删除失败', err);
      wx.showToast({ title: '删除失败，请检查权限', icon: 'none' });
    });
  },

  goToDetail(e) {
    const id = e.currentTarget.dataset.id;
    const meal = e.currentTarget.dataset.meal;
    const mealStr = encodeURIComponent(JSON.stringify(meal));
    wx.navigateTo({ url: `/pages/detail/detail?id=${id}&meal=${mealStr}` });
  }
});