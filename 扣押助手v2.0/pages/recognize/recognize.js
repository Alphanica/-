const { validateDeviceInfo } = require('../../utils/parser.js')

// 生成CSV文件
function generateCSV(data) {
  return new Promise((resolve, reject) => {
    try {
      const records = Array.isArray(data) ? data : [data]
      const headers = ['设备名称', '型号', '序列号', 'IMEI', 'MEID', '系统版本', '存储容量', '颜色', '持有人', '扣押时间', '扣押地点', '备注']
      const keys = ['deviceName', 'model', 'serialNumber', 'imei', 'meid', 'systemVersion', 'storage', 'color', 'owner', 'seizureTime', 'seizureLocation', 'remarks']
      
      // 创建CSV内容
      let csvContent = '\uFEFF' + headers.join(',') + '\n'
      
      records.forEach(record => {
        const row = keys.map(key => {
          const value = (record[key] || '').toString()
          // 处理包含逗号、换行或引号的内容
          if (value.includes(',') || value.includes('\n') || value.includes('"')) {
            return `"${value.replace(/"/g, '""')}"`
          }
          return value
        }).join(',')
        csvContent += row + '\n'
      })
      
      // 写入临时文件
      const fs = wx.getFileSystemManager()
      const fileName = `扣押记录_${Date.now()}.csv`
      const filePath = `${wx.env.USER_DATA_PATH}/${fileName}`
      
      fs.writeFile({
        filePath: filePath,
        data: csvContent,
        encoding: 'utf8',
        success: () => resolve(filePath),
        fail: (err) => reject(new Error('保存文件失败: ' + err.errMsg))
      })
    } catch (error) {
      reject(error)
    }
  })
}

Page({
  data: {
    deviceInfo: {
      deviceName: '',
      model: '',
      serialNumber: '',
      imei: '',
      meid: '',
      systemVersion: '',
      storage: '',
      color: '',
      owner: '',
      seizureTime: '',
      seizureLocation: '',
      remarks: '',
      imagePath: '',
      ocrText: ''
    },
    readonly: false,
    loading: false,
    loadingText: '处理中...',
    showOCRText: false,
    
    // 日期时间选择器数据
    years: [],
    months: [],
    days: [],
    hours: [],
    minutes: [],
    dateTimeIndex: [0, 0, 0, 0, 0],
    dateTimeRange: [[], [], [], [], []]
  },

  onLoad(options) {
    this.initDateTimePicker()
    
    if (options.data) {
      try {
        const data = JSON.parse(decodeURIComponent(options.data))
        this.setData({
          'deviceInfo': { ...this.data.deviceInfo, ...data }
        })
        
        // 设置日期选择器索引
        if (data.seizureTime) {
          this.setDateTimeIndex(data.seizureTime)
        }
      } catch (e) {
        console.error('解析数据失败:', e)
      }
    }
    
    if (options.readonly === 'true') {
      this.setData({ readonly: true })
    }
  },

  // 初始化日期时间选择器
  initDateTimePicker() {
    const now = new Date()
    const currentYear = now.getFullYear()
    
    const years = Array.from({ length: 21 }, (_, i) => (currentYear - 10 + i) + '年')
    const months = Array.from({ length: 12 }, (_, i) => (i + 1) + '月')
    const days = this.getDays(currentYear, now.getMonth() + 1)
    const hours = Array.from({ length: 24 }, (_, i) => i.toString().padStart(2, '0') + '时')
    const minutes = Array.from({ length: 60 }, (_, i) => i.toString().padStart(2, '0') + '分')
    
    this.setData({
      years, months, days, hours, minutes,
      dateTimeRange: [years, months, days, hours, minutes]
    })
  },

  // 获取某月的天数
  getDays(year, month) {
    const daysInMonth = new Date(year, month, 0).getDate()
    return Array.from({ length: daysInMonth }, (_, i) => (i + 1) + '日')
  },

  // 设置日期时间索引
  setDateTimeIndex(dateTimeStr) {
    const date = new Date(dateTimeStr.replace(/-/g, '/'))
    if (isNaN(date.getTime())) return
    
    const year = date.getFullYear()
    const month = date.getMonth() + 1
    const day = date.getDate()
    const hour = date.getHours()
    const minute = date.getMinutes()
    
    const yearIndex = this.data.years.indexOf(year + '年')
    const days = this.getDays(year, month)
    
    this.setData({
      days,
      'dateTimeRange[2]': days,
      dateTimeIndex: [
        yearIndex >= 0 ? yearIndex : 0,
        month - 1,
        day - 1,
        hour,
        minute
      ]
    })
  },

  // 日期时间选择器变化
  onDateTimeChange(e) {
    const values = e.detail.value
    const year = parseInt(this.data.years[values[0]])
    const month = values[1] + 1
    const day = values[2] + 1
    const hour = values[3].toString().padStart(2, '0')
    const minute = values[4].toString().padStart(2, '0')
    
    const seizureTime = `${year}-${month.toString().padStart(2, '0')}-${day.toString().padStart(2, '0')} ${hour}:${minute}`
    this.setData({ 'deviceInfo.seizureTime': seizureTime })
  },

  // 列变化
  onDateTimeColumnChange(e) {
    if (e.detail.column === 0 || e.detail.column === 1) {
      const yearIndex = e.detail.column === 0 ? e.detail.value : this.data.dateTimeIndex[0]
      const monthIndex = e.detail.column === 1 ? e.detail.value : this.data.dateTimeIndex[1]
      const year = parseInt(this.data.years[yearIndex])
      const month = monthIndex + 1
      const days = this.getDays(year, month)
      
      this.setData({
        days,
        'dateTimeRange[2]': days
      })
    }
  },

  // 输入框变化
  onInputChange(e) {
    const field = e.currentTarget.dataset.field
    const value = e.detail.value
    this.setData({ [`deviceInfo.${field}`]: value })
  },

  // 文本域变化
  onTextareaChange(e) {
    const field = e.currentTarget.dataset.field
    const value = e.detail.value
    this.setData({ [`deviceInfo.${field}`]: value })
  },

  // 预览图片
  previewImage() {
    if (this.data.deviceInfo.imagePath) {
      wx.previewImage({ urls: [this.data.deviceInfo.imagePath] })
    }
  },

  // 重新拍摄
  retakePhoto() {
    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      sourceType: ['camera', 'album'],
      success: (res) => {
        this.setData({ 'deviceInfo.imagePath': res.tempFiles[0].tempFilePath })
      }
    })
  },

  // 切换显示OCR原文
  toggleOCRText() {
    this.setData({ showOCRText: !this.data.showOCRText })
  },

  // 保存草稿
  saveDraft() {
    const drafts = wx.getStorageSync('seizureDrafts') || []
    const draft = {
      ...this.data.deviceInfo,
      id: 'draft_' + Date.now(),
      saveTime: new Date().toISOString()
    }
    drafts.unshift(draft)
    wx.setStorageSync('seizureDrafts', drafts)

    wx.showToast({ title: '草稿已保存', icon: 'success' })
  },

  // 提交记录
  submitRecord() {
    const validation = validateDeviceInfo(this.data.deviceInfo)
    if (!validation.valid) {
      wx.showToast({ title: validation.errors[0], icon: 'none' })
      return
    }

    this.setData({ loading: true, loadingText: '正在提交...' })

    // 保存到本地
    const record = {
      ...this.data.deviceInfo,
      id: 'local_' + Date.now(),
      createTime: new Date().toISOString()
    }

    const records = wx.getStorageSync('seizureRecords') || []
    records.unshift(record)
    wx.setStorageSync('seizureRecords', records)

    this.setData({ loading: false })

    wx.showToast({ title: '提交成功', icon: 'success' })

    // 询问是否导出
    setTimeout(() => {
      wx.showModal({
        title: '导出Excel',
        content: '记录已保存，是否立即导出Excel？',
        confirmText: '导出',
        cancelText: '稍后',
        success: (res) => {
          if (res.confirm) {
            this.doExportExcel()
          } else {
            wx.switchTab({ url: '/pages/index/index' })
          }
        }
      })
    }, 1500)
  },

  // 导出Excel
  exportExcel() {
    wx.showModal({
      title: '导出Excel',
      content: '确定要导出当前记录为Excel文件吗？',
      confirmText: '导出',
      success: (res) => {
        if (res.confirm) {
          this.doExportExcel()
        }
      }
    })
  },

  // 执行导出
  async doExportExcel() {
    this.setData({ loading: true, loadingText: '正在生成Excel...' })

    try {
      const tempPath = await generateCSV(this.data.deviceInfo)

      this.setData({ loadingText: '正在打开文件...' })
      
      wx.openDocument({
        filePath: tempPath,
        fileType: 'xlsx',
        showMenu: true,
        success: () => {
          wx.showToast({ title: '导出成功', icon: 'success' })
        },
        fail: () => {
          // 尝试分享
          wx.shareFileMessage({
            filePath: tempPath,
            success: () => {
              wx.showToast({ title: '分享成功', icon: 'success' })
            },
            fail: () => {
              wx.showToast({ title: '打开文件失败', icon: 'none' })
            }
          })
        }
      })
    } catch (error) {
      wx.showToast({ title: error.message || '导出失败', icon: 'none' })
    } finally {
      this.setData({ loading: false })
    }
  }
})
