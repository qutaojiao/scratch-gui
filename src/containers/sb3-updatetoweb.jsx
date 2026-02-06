import bindAll from "lodash.bindall";
import PropTypes from "prop-types";
import React from "react";
import { connect } from "react-redux";
import {
    projectTitleInitialState,
    setProjectTitle,
} from "../reducers/project-title";
import downloadBlob from "../lib/download-blob";
import { setProjectUnchanged } from "../reducers/project-changed";
import { showStandardAlert, showAlertWithTimeout } from "../reducers/alerts";
import { setFileHandle } from "../reducers/tw";
import FileSystemAPI from "../lib/tw-filesystem-api";
import { getIsShowingProject } from "../reducers/project-state";
// import updatetowebBlob from '../lib/updatetoweb-blob';
import log from "../lib/log";

// from sb-file-uploader-hoc.jsx
const getProjectTitleFromFilename = (fileInputFilename) => {
    if (!fileInputFilename) return "";
    // only parse title with valid scratch project extensions
    // (.sb, .sb2, and .sb3)
    const matches = fileInputFilename.match(/^(.*)\.sb[23]?$/);
    if (!matches) return "";
    return matches[1].substring(0, 100); // truncate project title to max 100 chars
};


// 设置接口模式，分为新增和修改
var apiMode="add";      //modify修改
var _project_title='';  //初始化id

/**
 * Project saver component passes a downloadProject function to its child.
 * It expects this child to be a function with the signature
 *     function (downloadProject, props) {}
 * The component can then be used to attach project saving functionality
 * to any other component:
 *
 * <SB3UpdateToWeb>{(downloadProject, props) => (
 *     <MyCoolComponent
 *         onClick={downloadProject}
 *         {...props}
 *     />
 * )}</SB3UpdateToWeb>
 */
class SB3UpdateToWeb extends React.Component {
    constructor(props) {
        super(props);
        bindAll(this, [
            "downloadProject",
            "saveAsNew",
            "saveToLastFile",
            "saveToLastFileOrNew",
            "saveFileYun",
            // 'loadYunProject'
            "failedYunSave",
            "finishedYunSaving"
        ]);
    }
    startedSaving() {
        this.props.onShowSavingAlert();
    }
    finishedSaving() {
        this.props.onProjectUnchanged();
        this.props.onShowSaveSuccessAlert();
        if (this.props.onSaveFinished) {
            this.props.onSaveFinished();
        }
    }
    finishedYunSaving() {
        this.props.onProjectUnchanged();
        this.props.onShowSaveYunSuccessAlert();
        if (this.props.onSaveFinished) {
            this.props.onSaveFinished();
        }
    }
    failedYunSave() {
        this.props.onProjectUnchanged();
        this.props.onShowSaveErrorAlert();
        if (this.props.onSaveFinished) {
            this.props.onSaveFinished();
        }
    }
    downloadProject() {
        if (!this.props.canSaveProject) {
            return;
        }
        this.startedSaving();
        this.props.saveProjectSb3().then((content) => {
            this.finishedSaving();
            console.log(`文件名：${this.props.projectFilename}`);
            // console.log(content);
            downloadBlob(this.props.projectFilename, content);
        });
    }
    async saveAsNew() {
        if (!this.props.canSaveProject) {
            return;
        }
        try {
            const handle = await FileSystemAPI.showSaveFilePicker(
                this.props.projectFilename
            );
            await this.saveToHandle(handle);
            this.props.onSetFileHandle(handle);
            const title = getProjectTitleFromFilename(handle.name);
            if (title) {
                this.props.onSetProjectTitle(title);
            }
        } catch (e) {
            this.handleSaveError(e);
        }
    }
    async saveToLastFile() {
        try {
            await this.saveToHandle(this.props.fileHandle);
        } catch (e) {
            this.handleSaveError(e);
        }
    }
    saveToLastFileOrNew() {
        if (this.props.fileHandle) {
            return this.saveToLastFile();
        }
        return this.saveAsNew();
    }

    
    async saveFileYun() {
        let _this=this;

        // 获取url参数
        const result = new URLSearchParams(location.search);
        // var _codeType='';

        // console.log(result);

        // 从 localStorage 获取正在编辑中的项目id
        let editingID = localStorage.getItem("editingID");


        console.log(editingID);
        
        // if (result) {
            // console.log(result.get("code_type"));
            // console.log(result.get("project_title"));
        
            // _codeType = result.get("code_type");
            // console.log("_project_title="+_project_title);
            if(editingID != null && editingID != 'undefined'){
                // console.log("ddd");
                _project_title = editingID;
                apiMode="modify";
            }
        // }
          

        if(apiMode == "add"){
            try {
                // 获取 token
                const token = localStorage.getItem('token');
    
                // 获取localStorage中的用户信息
                let userInfo = JSON.parse(localStorage.getItem('userData'));
    
                // console.log(result.get("code_type"));
                // console.log(result.get("user_id"));
                // console.log(result.get("project_title"));
                if(!userInfo){
                    // showToast("未登录！请先返回首页登录之后再保存~",2000, 'rgb(255 165 0)');
                    if (confirm("检测到你未登陆，是否前往登陆？")) {
                        window.location.href = window.location.origin + "/sign-in.html?callback=" + window.location.href;
                        // window.open(window.location.origin + "/sign-in.html?callback=" + window.location.href, "_blank");
                    } 
                    return;
                }
    
                var _userId = userInfo.user_id;
                
    
                if (!this.props.canSaveProject) {
                    return;
                }
                this.startedSaving();
    
                const content = await this.props.saveProjectSb3();
                const title = window.scratch.getProjectName() || '未命名项目';
                // const title = this.props.projectFilename;
                // if (title) {
                //     this.props.onSetProjectTitle(title);
                // }
    
                // console.log(title + ":" + content);
    
                const now = new Date(); // 创建一个Date对象，表示当前时间
                const timestamp = now.getTime(); // 获取当前时间的时间戳
    
                let blob = content;
                //设置BLOG转化为文件
                var file = new File([blob], `${_userId}-${timestamp}.sb3`, {
                    type: blob.type,
                    lastModified: Date.now(),
                });
                //设置转化为FORMDATA提交
                // var tempdata = new FormData();
                // tempdata.append("fileInfo", file);
                // console.log(file);
                
                let _image;
                window.scratch.getProjectCover((file) => {
                    // console.log(file);
                    _image = file;
                    //上传截图文件
                });
    
                const form = new FormData();
                form.append("action", "add");
                form.append("title", title);
                // form.append("description", "这是描述");
                // form.append("lang", "scratch");
                // form.append("status", "public");
                form.append("image", _image);
                // form.append("category_id", "1");
                // form.append("tag_id", "1");
                form.append("fileInfo", file);
    
                // console.log(form);
    
                const options = {
                    async: true,
                    crossDomain: true,
                    method: 'POST',
                    headers: {
                        Authorization: 'Bearer ' + token,
                    },
                    mimeType: "multipart/form-data"
                };
    
                options.body = form;
                // var saveState = false;
                fetch('https://gp.qutaojiao.com/api/create_scratch.php', options)
                    .then(response => response.json())
                    .then(function (res) {
                        // saveState = true;
                        console.log(res);
                        
                        if(res.status=="success"){
                            apiMode = "modify";
                            _project_title=res.message;

                            // 将值存储在 localStorage 中
                            localStorage.setItem("editingID", _project_title);

                            // 显示发布的按钮
                            let menuButton3 = document.querySelector('.publish-post');
                            menuButton3.style.display = 'block';

                            _this.finishedYunSaving();
                            
                        }else{
                            alert(res.message);
                            _this.failedYunSave();
                        }
                        
                    })
                    .catch((error) => {
                        // saveState = false;
                        console.log("错误:", error);
                        
                        _this.failedYunSave();
                    });
                // saveState ? _this.finishedYunSaving() : _this.failedYunSave();
            } catch (e) {
                _this.handleSaveError(e);
            }
            // this.finishedYunSaving();
        } else if (apiMode == "modify"){
            console.log("修改项目");
            try {
                // 获取 token
                const token = localStorage.getItem('token');
    
                // 获取localStorage中的用户信息
                let userInfo = JSON.parse(localStorage.getItem('userData'));
                if(!userInfo){
                    // showToast("未登录！请先返回首页登录之后再保存~",2000, 'rgb(255 165 0)');
                    if (confirm("检测到你未登陆，是否前往登陆？")) {
                        window.location.href = window.location.origin + "/sign-in.html?callback=" + window.location.href;
                    } 
                    return;
                }
    
                // console.log(result.get("code_type"));
                // console.log(result.get("user_id"));
                // console.log(result.get("project_title"));
    
                var _userId = userInfo.user_id;
                
    
                if (!this.props.canSaveProject) {
                    return;
                }
                this.startedSaving();
    
                const content = await this.props.saveProjectSb3();
                const title = window.scratch.getProjectName() || '未命名项目';
                // const title = this.props.projectFilename;
                // if (title) {
                //     this.props.onSetProjectTitle(title);
                // }
    
                // console.log(title + ":" + content);
    
                const now = new Date(); // 创建一个Date对象，表示当前时间
                const timestamp = now.getTime(); // 获取当前时间的时间戳
    
                let blob = content;
                // console.log(blob);
                //设置BLOG转化为文件
                var file = new File([blob], `${_project_title}.sb3`, {
                    type: blob.type,
                    lastModified: Date.now(),
                });
                //设置转化为FORMDATA提交
                // var tempdata = new FormData();
                // tempdata.append("fileInfo", file);
                // console.log(file);
    
                let _image;
                window.scratch.getProjectCover((file) => {
                    // console.log(file);
                    _image = file;
                    //上传截图文件
                });
                
    
                const form = new FormData();
                form.append("action", "modify");
                form.append("title", title);
                form.append("post_id", _project_title);     //获取url中的id参数
                // form.append("description", "这是描述");
                // form.append("lang", "scratch");
                // form.append("status", "public");
                form.append("image", _image);
                // form.append("category_id", "1");
                // form.append("tag_id", "1");
                form.append("fileInfo", file);
    
                console.log(form);
    
                const options = {
                    async: true,
                    crossDomain: true,
                    method: 'POST',
                    headers: {
                        Authorization: 'Bearer ' + token,
                    },
                    mimeType: "multipart/form-data"
                };
    
                options.body = form;
                var saveState = false;
                fetch('https://gp.qutaojiao.com/api/create_scratch.php', options)
                    .then(response => response.json())
                    .then(function (res) {
                        saveState = true;
                        console.log(res);
                        apiMode = "modify";
                        if(res.status=="success"){
                            _project_title=res.message.$oid;

                            _this.finishedYunSaving();
                        }else{
                            alert(res.message);
                            _this.failedYunSave();
                        }
                    })
                    .catch((error) => {
                        saveState = false;
                        console.log("错误:", error);
                        _this.failedYunSave();
                    });
                // saveState ? _this.finishedYunSaving() : _this.failedYunSave();
            } catch (e) {
                _this.handleSaveError(e);
            }
            // _this.finishedYunSaving();
        }
        
    }
    


    async saveToHandle(handle) {
        if (!this.props.canSaveProject) {
            return;
        }
        // Obtain the writable very early, otherwise browsers won't give us the handle when we ask.
        const writable = await FileSystemAPI.createWritable(handle);
        try {
            this.startedSaving();
            const content = await this.props.saveProjectSb3();
            await FileSystemAPI.writeToWritable(writable, content);
            this.finishedSaving();
        } finally {
            // Always close the handle regardless of errors.
            await FileSystemAPI.closeWritable(writable);
        }
    }
    handleSaveError(e) {
        // AbortError can happen when someone cancels the file selector dialog
        if (e && e.name === "AbortError") {
            return;
        }
        log.error(e);
        this.props.onShowSaveErrorAlert();
    }
    render() {
        const { children } = this.props;
        return children(
            this.props.className,
            this.saveFileYun
            // this.loadYunProject
        );
    }
}


const getProjectFilename = (curTitle, defaultTitle) => {
    let filenameTitle = curTitle;
    if (!filenameTitle || filenameTitle.length === 0) {
        filenameTitle = defaultTitle;
    }
    return `${filenameTitle.substring(0, 100)}.sb3`;
};

SB3UpdateToWeb.propTypes = {
    children: PropTypes.func,
    className: PropTypes.string,
    fileHandle: PropTypes.shape({
        name: PropTypes.string,
    }),
    onSaveFinished: PropTypes.func,
    projectFilename: PropTypes.string,
    saveProjectSb3: PropTypes.func,
    canSaveProject: PropTypes.bool,
    onSetFileHandle: PropTypes.func,
    onSetProjectTitle: PropTypes.func,
    onShowSavingAlert: PropTypes.func,
    onShowSaveSuccessAlert: PropTypes.func,
    onShowSaveYunSuccessAlert: PropTypes.func,
    onShowSaveErrorAlert: PropTypes.func,
    onProjectUnchanged: PropTypes.func,
};
SB3UpdateToWeb.defaultProps = {
    className: "",
};

const mapStateToProps = (state) => ({
    fileHandle: state.scratchGui.tw.fileHandle,
    saveProjectSb3: state.scratchGui.vm.saveProjectSb3.bind(
        state.scratchGui.vm
    ),
    canSaveProject: getIsShowingProject(
        state.scratchGui.projectState.loadingState
    ),
    projectFilename: getProjectFilename(
        state.scratchGui.projectTitle,
        projectTitleInitialState
    ),
});

const mapDispatchToProps = (dispatch) => ({
    onSetFileHandle: (fileHandle) => dispatch(setFileHandle(fileHandle)),
    onSetProjectTitle: (title) => dispatch(setProjectTitle(title)),
    onShowSavingAlert: () => showAlertWithTimeout(dispatch, "saving"),
    onShowSaveSuccessAlert: () =>
        showAlertWithTimeout(dispatch, "twSaveToDiskSuccess"),
    onShowSaveYunSuccessAlert: () =>
        showAlertWithTimeout(dispatch, "saveSuccess"),
    onShowSaveErrorAlert: () => dispatch(showStandardAlert("savingError")),
    onProjectUnchanged: () => dispatch(setProjectUnchanged()),
});

export default connect(mapStateToProps, mapDispatchToProps)(SB3UpdateToWeb);
