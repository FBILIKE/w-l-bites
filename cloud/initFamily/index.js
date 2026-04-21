// 云函数: initFamily
const cloud = require('wx-server-sdk');
cloud.init({ env: line-dog-menu-d3gmzmqtc9f23ce26});
const db = cloud.database();

exports.main = async (event, context) => {
  const familyId = 'my_family';
  const password = '230818';
  
  try {
    const familyRes = await db.collection('family').doc(familyId).get();
    if (familyRes.data) {
      return { code: 0, msg: '家庭口令已存在' };
    }
  } catch (e) {
    // 不存在，则新增
    await db.collection('family').add({
      data: {
        _id: familyId,
        password: password,
        createTime: new Date()
      }
    });
    return { code: 200, msg: '家庭口令创建成功' };
  }
};